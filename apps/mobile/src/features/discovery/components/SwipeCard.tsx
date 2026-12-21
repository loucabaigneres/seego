import { Image } from 'expo-image';
import { useEffect, useImperativeHandle, useState, type Ref } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  clamp,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  useAnimatedReaction,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import {
  categoryMeta,
  cleanDescription,
  placeCategory,
  placePhotos,
  placeSubcategories,
} from '@/domain/place';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { colors, radii } from '@seego/ui';
import { cn, IconButton, PhotoScrim, PlaceDetails, Tag, Text } from '@/ui';
import { ImageIcon, MapPinIcon, XIcon } from '@/ui/icons';

import type { DiscoveryPlace } from '../lib/discovery-place';
import { dragIntent, photoTapTarget, settlesExpanded, swipeOutcome } from '../lib/swipe-gesture';

/** The deck's size, and how far the top card grows on each side to cover the screen. */
export interface DeckBounds {
  width: number;
  height: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export const NO_BOUNDS: DeckBounds = { width: 0, height: 0, top: 0, bottom: 0, left: 0, right: 0 };

export interface SwipeCardHandle {
  /** Throws the card off screen (upwards for a super like), then calls `onDone`. */
  flyOut: (direction: 'like' | 'skip' | 'superlike', onDone: () => void) => void;
  /** Opens the details under the photo, or closes them. */
  toggleDetails: () => void;
}

const FLY_OUT_TIMING = { duration: 320, easing: Easing.in(Easing.ease) };
/** The card tilts 0.05° per dragged pixel, up to 20° when it flies out. */
const MAX_TILT = 20;
const TILT_DISTANCE = MAX_TILT / 0.05;
/** The card follows the finger fully on x, loosely on y. */
const VERTICAL_FOLLOW = 0.3;
/** Movement, in px, before a touch becomes a drag rather than a tap. */
const DRAG_START = 6;

/** Share of the card the photo keeps once the details are open. */
const EXPANDED_PHOTO_RATIO = 0.42;
/** Finishes a details drag (or a tap on ⓘ) smoothly, without bouncing. */
const SETTLE_TIMING = { duration: 320, easing: Easing.out(Easing.cubic) };
/** The title and tags printed on the photo are gone by this point of the opening. */
const OVERLAY_FADE_END = 0.4;
/** While the details are dragged, the card grows by this much to stand out, then settles back. */
const LIFT_SCALE = 0.04;

const ACCESSIBILITY_ACTIONS = [
  { name: 'like', label: 'J’adore' },
  { name: 'superlike', label: 'Super like' },
  { name: 'skip', label: 'Passer' },
  { name: 'details', label: 'Voir les détails' },
];

export interface SwipeCardProps {
  place: DiscoveryPlace;
  /** 0 for the top card, then 1 and 2 behind it. */
  position: number;
  /** True while a card flies out: gestures wait for it to finish. */
  isLeaving: boolean;
  /** Horizontal drag of the top card, shared with the action buttons. */
  dragX: SharedValue<number>;
  onDecide: (liked: boolean, superLiked?: boolean) => void;
  /** Whether the details are open; owned by the deck, so it is reset when the card changes. */
  isExpanded?: boolean;
  /** Asks to open or close the details (drag, ⓘ, back button, screen reader). */
  onExpandedChange?: (expanded: boolean) => void;
  bounds: SharedValue<DeckBounds>;
  /** Top card only: mirrors how open its details are. */
  detailsProgress?: SharedValue<number>;
  ref?: Ref<SwipeCardHandle>;
}

export function SwipeCard({
  place,
  position,
  isLeaving,
  dragX,
  onDecide,
  isExpanded = false,
  onExpandedChange,
  bounds,
  detailsProgress,
  ref,
}: SwipeCardProps) {
  const { width: screenWidth } = useWindowDimensions();
  const [photoIndex, setPhotoIndex] = useState(0);
  // Each card owns its motion: the card that leaves is unmounted, nothing has to be reset.
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(1);
  /** 0 = photo only, 1 = photo on top and details under it. Follows the finger. */
  const expansion = useSharedValue(0);
  const expansionAtStart = useSharedValue(0);
  /** 1 while a details drag is held, 0 otherwise. */
  const lift = useSharedValue(0);
  /** Decided on the first move of each drag. */
  const intent = useSharedValue<'pending' | 'swipe' | 'expand'>('pending');

  const isTop = position === 0;
  const photos = placePhotos(place);
  const photo = photos.at(Math.min(photoIndex, photos.length - 1));
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const category = placeCategory(place);
  const tags = placeSubcategories(place).slice(0, 3);
  const description = cleanDescription(place.description);
  const location = [place.city, place.country].filter(Boolean).join(', ');

  useAnimatedReaction(
    () => expansion.get(),
    (value) => detailsProgress?.set(value),
    [detailsProgress],
  );

  // The other photos only show on tap: load them as soon as the card reaches the top.
  useEffect(() => {
    const otherPhotos = placePhotos(place).slice(1);
    if (isTop && otherPhotos.length > 0) Image.prefetch(otherPhotos);
  }, [isTop, place]);

  const settleDetails = (expanded: boolean) => {
    expansion.set(withTiming(expanded ? 1 : 0, SETTLE_TIMING));
    onExpandedChange?.(expanded);
  };

  useHardwareBack(() => {
    if (!isTop || !isExpanded) return false;
    settleDetails(false);
    return true;
  });

  useImperativeHandle(ref, () => ({
    flyOut: (direction, onDone) => {
      opacity.set(withTiming(0, FLY_OUT_TIMING));
      if (direction === 'superlike') {
        translateY.set(
          withTiming(-screenWidth * 2.5, FLY_OUT_TIMING, (finished) => {
            if (finished) scheduleOnRN(onDone);
          }),
        );
        return;
      }
      const sign = direction === 'like' ? 1 : -1;
      translateX.set(
        withTiming(sign * screenWidth * 1.5, FLY_OUT_TIMING, (finished) => {
          if (finished) scheduleOnRN(onDone);
        }),
      );
    },
    toggleDetails: () => settleDetails(!isExpanded),
  }));

  // One pan for the photo and one for the details handle: a gesture object can't be shared.
  const createPan = () =>
    Gesture.Pan()
      .enabled(isTop && !isLeaving)
      .minDistance(DRAG_START)
      .onStart(() => {
        intent.set('pending');
        expansionAtStart.set(expansion.get());
      })
      .onUpdate((event) => {
        // Not in `onStart`: its translation can still be 0, which would always read as a swipe.
        if (intent.get() === 'pending') {
          if (event.translationX === 0 && event.translationY === 0) return;
          intent.set(dragIntent(event.translationX, event.translationY, isExpanded));
          if (intent.get() === 'expand') lift.set(withSpring(1));
        }
        if (intent.get() === 'expand') {
          // The edge between photo and details stays under the finger.
          const travel = bounds.get().height * (1 - EXPANDED_PHOTO_RATIO);
          if (travel > 0) {
            expansion.set(clamp(expansionAtStart.get() - event.translationY / travel, 0, 1));
          }
          return;
        }
        translateX.set(event.translationX);
        translateY.set(event.translationY);
        dragX.set(event.translationX);
      })
      .onEnd((event) => {
        if (intent.get() === 'expand') {
          const expanded = settlesExpanded(expansion.get(), event.velocityY);
          expansion.set(withTiming(expanded ? 1 : 0, SETTLE_TIMING));
          lift.set(withSpring(0));
          if (onExpandedChange) scheduleOnRN(onExpandedChange, expanded);
          return;
        }
        const outcome = swipeOutcome(event.translationX, event.velocityX);
        if (outcome) {
          scheduleOnRN(onDecide, outcome === 'like');
          return;
        }
        translateX.set(withSpring(0));
        translateY.set(withSpring(0));
        dragX.set(withSpring(0));
      });

  const tap = Gesture.Tap()
    .enabled(isTop && !isLeaving)
    .maxDistance(DRAG_START)
    .runOnJS(true)
    .onEnd((event, success) => {
      // Read from the shared values: an onLayout state would re-render on every frame of the growth.
      const edges = bounds.get();
      const width = edges.width + expansion.get() * (edges.left + edges.right);
      if (!success || width === 0) return;
      const target = photoTapTarget(event.x / width, photos.length);
      if (target === 'previous') setPhotoIndex((index) => Math.max(0, index - 1));
      if (target === 'next') setPhotoIndex((index) => Math.min(photos.length - 1, index + 1));
    });

  const animatedStyle = useAnimatedStyle(() => {
    const x = translateX.get();
    const tilt = interpolate(
      x,
      [-TILT_DISTANCE, TILT_DISTANCE],
      [-MAX_TILT, MAX_TILT],
      Extrapolation.CLAMP,
    );
    // Opening, the card grows over the header and buttons until it covers the screen.
    const grow = expansion.get();
    const edges = bounds.get();
    return {
      opacity: opacity.get(),
      top: -grow * edges.top,
      bottom: -grow * edges.bottom,
      left: -grow * edges.left,
      right: -grow * edges.right,
      transform: [
        { translateX: x },
        { translateY: translateY.get() * VERTICAL_FOLLOW },
        { rotate: `${tilt}deg` },
        { scale: 1 + lift.get() * LIFT_SCALE },
      ],
    };
  });

  /** Card size at the current expansion: from the deck's size up to the whole screen. */
  const grownSize = () => {
    'worklet';
    const edges = bounds.get();
    const grow = expansion.get();
    return {
      width: edges.width + grow * (edges.left + edges.right),
      height: edges.height + grow * (edges.top + edges.bottom),
    };
  };
  const frameStyle = useAnimatedStyle(() => {
    const grow = expansion.get();
    return { borderRadius: (1 - grow) * radii.card, borderWidth: 1 - grow };
  });
  // The photo shrinks from the bottom while the details rise into the space it frees.
  const photoStyle = useAnimatedStyle(() => ({
    bottom: expansion.get() * grownSize().height * (1 - EXPANDED_PHOTO_RATIO),
  }));
  // Android reloads an expo-image each time its size changes, which blanked the photo while the
  // card grew: it keeps the deck's size, and a centred zoom makes it cover the photo frame.
  const imageStyle = useAnimatedStyle(() => {
    const edges = bounds.get();
    if (edges.height === 0) return { width: '100%', height: '100%' };
    const size = grownSize();
    const visibleHeight = size.height * (1 - expansion.get() * (1 - EXPANDED_PHOTO_RATIO));
    const zoom = Math.max(1, size.width / edges.width, visibleHeight / edges.height);
    return {
      width: edges.width,
      height: edges.height,
      transform: [
        { translateX: (size.width - edges.width) / 2 },
        { translateY: (visibleHeight - edges.height) / 2 },
        { scale: zoom },
      ],
    };
  });
  const detailsStyle = useAnimatedStyle(() => {
    const height = grownSize().height * (1 - EXPANDED_PHOTO_RATIO);
    return { height, transform: [{ translateY: (1 - expansion.get()) * height }] };
  });
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(expansion.get(), [0, OVERLAY_FADE_END], [1, 0], Extrapolation.CLAMP),
  }));
  const closeStyle = useAnimatedStyle(() => ({ opacity: expansion.get() }));

  return (
    <Animated.View
      // Expanded, the details' own controls must be reachable one by one.
      accessible={isTop && !isExpanded}
      aria-hidden={!isTop}
      aria-label={place.locationName ?? 'Lieu'}
      accessibilityActions={isTop ? ACCESSIBILITY_ACTIONS : undefined}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (actionName === 'like' || actionName === 'skip') onDecide(actionName === 'like');
        if (actionName === 'superlike') onDecide(true, true);
        if (actionName === 'details') settleDetails(!isExpanded);
      }}
      // Motion only: on web, Reanimated's prebuilt views ignore `className`.
      style={[StyleSheet.absoluteFill, animatedStyle]}
    >
      <Animated.View style={[styles.frame, frameStyle]}>
        <GestureDetector gesture={Gesture.Race(createPan(), tap)}>
          <Animated.View style={[styles.photo, photoStyle]}>
            {/* Only for a missing or broken photo: kept behind every photo, it showed through the cross-fade. */}
            {(!photo || photo === failedPhoto) && (
              <View className="absolute inset-0 items-center justify-center">
                <ImageIcon size={64} color={colors.ink.muted} />
              </View>
            )}
            <Animated.View style={[styles.image, imageStyle]}>
              <Image
                source={photo}
                onError={() => setFailedPhoto(photo ?? null)}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                transition={150}
                priority={isTop ? 'high' : 'normal'}
                accessibilityIgnoresInvertColors
              />
            </Animated.View>
            <PhotoScrim edge="top" className="h-28" />

            <Animated.View style={[StyleSheet.absoluteFill, overlayStyle]} pointerEvents="none">
              <PhotoScrim edge="bottom" className="h-3/5" />
              <View className="absolute inset-x-0 bottom-0 gap-2 p-5">
                {location ? (
                  <View className="flex-row items-center gap-1.5">
                    <MapPinIcon size={16} weight="fill" color={colors.accent} />
                    <Text variant="caption" tone="inverse" numberOfLines={1} className="flex-1">
                      {location}
                    </Text>
                  </View>
                ) : null}
                {/* Long names shrink, then end in "…": the full name is in the details. */}
                <Text
                  variant="title"
                  tone="inverse"
                  numberOfLines={2}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {place.locationName}
                </Text>
                {description ? (
                  <Text tone="inverse" numberOfLines={2} className="text-control opacity-80">
                    {description}
                  </Text>
                ) : null}
                {tags.length > 0 && (
                  <View className="flex-row flex-wrap gap-1.5 pt-1">
                    {tags.map((tag) => (
                      <Tag
                        key={tag}
                        label={tag}
                        tone="photo"
                        className="border border-ink-inverse/35 bg-ink-inverse/15"
                      />
                    ))}
                  </View>
                )}
              </View>
            </Animated.View>

            <View className="absolute inset-x-0 top-0 gap-3 p-3">
              {photos.length > 1 && (
                <View className="flex-row gap-1">
                  {photos.map((url, index) => (
                    <View
                      key={url}
                      className={cn(
                        'h-[3px] flex-1 rounded-full',
                        index === photoIndex ? 'bg-ink-inverse' : 'bg-ink-inverse/35',
                      )}
                    />
                  ))}
                </View>
              )}
              {category && (
                <View className="self-start rounded-full bg-accent px-3 py-1">
                  <Text variant="caption" tone="brand" className="font-sans-semibold">
                    {categoryMeta(category).label}
                  </Text>
                </View>
              )}
            </View>
          </Animated.View>
        </GestureDetector>

        <Animated.View
          style={[styles.details, detailsStyle]}
          pointerEvents={isExpanded ? 'auto' : 'none'}
        >
          <View className="flex-1 bg-background">
            {/* Dragging the handle down closes the details, like the photo does. */}
            <GestureDetector gesture={createPan()}>
              <View className="items-center py-3">
                <View className="h-1.5 w-10 rounded-full bg-surface" />
              </View>
            </GestureDetector>
            {/* Only the top card can open: the cards behind skip this content. */}
            {isTop && (
              <ScrollView
                // pb-10 lifts the last line clear of the fade once scrolled to the end.
                contentContainerClassName="px-5 pb-10"
                showsVerticalScrollIndicator={false}
              >
                <PlaceDetails place={{ ...place, name: place.locationName }} />
              </ScrollView>
            )}
            {/* Fades the cut at the screen's bottom edge: the list reads as going on, not broken. */}
            {isTop && <PhotoScrim edge="bottom" color={colors.background} className="h-10" />}
          </View>
        </Animated.View>

        <Animated.View
          style={[styles.close, closeStyle]}
          pointerEvents={isExpanded ? 'auto' : 'none'}
        >
          <IconButton
            variant="scrim"
            label="Fermer les détails"
            icon={XIcon}
            onPress={() => settleDetails(false)}
          />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  photo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  // The border keeps the crema details apart from the crema screen; both fade as the card grows.
  frame: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.ink.DEFAULT,
    borderColor: colors.line.DEFAULT,
  },
  image: { position: 'absolute', top: 0, left: 0 },
  details: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  // Under the photo progress bars.
  close: { position: 'absolute', top: 24, right: 12 },
});
