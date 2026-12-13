import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { pluralize } from '@/domain/date';
import { countryFlag } from '@/domain/place';
import { colors } from '@seego/ui';
import { IconButton, PhotoScrim, Text } from '@/ui';
import { CaretDownIcon, ImageIcon, XIcon } from '@/ui/icons';

import { confidenceLabel, confidencePercent, type Destination } from '../lib/recommendation';
import { LikedPlacesThumbnails } from './LikedPlacesThumbnails';
import { MatchRing } from './MatchRing';

/** Ambiance pills under the liked places. */
const MAX_AMBIANCES = 6;

export interface DestinationResultProps {
  destination: Destination;
  confidence: number;
  likeCount: number;
  seenCount: number;
  onClose: () => void;
}

/** Scrollable body of the result once a destination is found, on the vino sheet. */
export function DestinationResult({
  destination,
  confidence,
  likeCount,
  seenCount,
  onClose,
}: DestinationResultProps) {
  const percent = confidencePercent(confidence);
  const ambiances = destination.topSubcategories.slice(0, MAX_AMBIANCES);
  const country = [countryFlag(destination.country), destination.country].filter(Boolean).join(' ');

  const scrollRef = useRef<ScrollViewInstance>(null);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [detailsY, setDetailsY] = useState(0);
  const [hasScrolled, setHasScrolled] = useState(false);
  // The details sit below the buttons: hint at them until the user scrolls.
  const showHint = !hasScrolled && contentHeight > viewportHeight + 1;

  return (
    <View className="flex-1">
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerClassName="gap-6 px-6 pb-6"
        scrollEventThrottle={100}
        onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
        onContentSizeChange={(_, height) => setContentHeight(height)}
        onScroll={(event) => {
          if (event.nativeEvent.contentOffset.y > 16) setHasScrolled(true);
        }}
      >
        <IconButton
          variant="scrim"
          label="Fermer"
          icon={XIcon}
          onPress={onClose}
          className="self-end"
        />

        {/* Polaroid of the city, over a tilted pesca print. Fixed size: its text ignores the system text size. */}
        <View className="-mt-6 h-48 w-44 self-center">
          <View className="absolute inset-x-2 inset-y-1.5 rotate-6 rounded-md bg-accent" />
          <View className="flex-1 -rotate-[4deg] gap-2.5 rounded-md bg-background p-2.5">
            <View className="flex-1 items-center justify-center overflow-hidden bg-ink">
              {destination.heroImage ? (
                <Image
                  source={destination.heroImage}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
              ) : (
                <ImageIcon size={40} color={colors.ink.muted} />
              )}
            </View>
            <View className="flex-row items-baseline justify-between gap-2 px-1">
              <Text
                tone="brand"
                numberOfLines={1}
                allowFontScaling={false}
                className="flex-1 font-display text-[22px] leading-6 android:pb-1.5"
              >
                {destination.city}
              </Text>
              {country ? (
                <Text
                  variant="caption"
                  numberOfLines={1}
                  allowFontScaling={false}
                  className="text-[10px] tracking-[1.4px]"
                >
                  {country}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        <View className="gap-1.5">
          <Text variant="overline" tone="accent">
            Ta destination idéale
          </Text>
          <Text
            variant="title"
            tone="inverse"
            role="heading"
            className="text-[44px] leading-[46px]"
          >
            {'C’est un\nmatch.'}
          </Text>
        </View>

        <View className="flex-row items-center gap-3.5">
          <MatchRing percent={percent} />
          <View className="flex-1 gap-0.5">
            <Text variant="label" tone="inverse" className="text-control">
              {confidenceLabel(percent)}
            </Text>
            <Text variant="caption" tone="inverse" className="opacity-75">
              D’après tes {pluralize(likeCount, 'coup de cœur', 'coups de cœur')} parmi{' '}
              {pluralize(seenCount, 'lieu', 'lieux')}.{percent < 90 && ' Continue pour affiner.'}
            </Text>
          </View>
        </View>

        {(destination.likedHere.length > 0 || ambiances.length > 0) && (
          <View className="gap-2.5" onLayout={(event) => setDetailsY(event.nativeEvent.layout.y)}>
            {destination.likedHere.length > 0 && (
              <>
                <Text variant="overline" tone="accent" className="opacity-80">
                  Tes coups de cœur à {destination.city}
                </Text>
                <LikedPlacesThumbnails places={destination.likedHere} />
              </>
            )}
            {ambiances.length > 0 && (
              <View className="flex-row flex-wrap gap-1.5 pt-1">
                {ambiances.map((ambiance) => (
                  <View
                    key={ambiance.name}
                    className="h-[30px] justify-center rounded-full border border-accent/45 px-3"
                  >
                    <Text tone="accent" className="font-sans-medium text-[13px] capitalize">
                      {ambiance.name}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>
      {showHint && (
        <>
          <PhotoScrim edge="bottom" color={colors.brand} className="h-24" />
          <Pressable
            role="button"
            onPress={() => scrollRef.current?.scrollTo({ y: detailsY })}
            className="absolute bottom-2 flex-row items-center gap-1.5 self-center rounded-full border border-accent/45 bg-brand px-4 py-2 active:opacity-80"
          >
            <Text tone="accent" className="font-sans-medium text-[14px]">
              {destination.likedHere.length > 0 ? 'Voir tes coups de cœur' : 'Voir plus'}
            </Text>
            <CaretDownIcon size={16} color={colors.accent} />
          </Pressable>
        </>
      )}
    </View>
  );
}
