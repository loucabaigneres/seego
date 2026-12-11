import { useRef, type RefObject } from 'react';
import { View, type HostInstance } from 'react-native';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DiscoveryPlace } from '../lib/discovery-place';
import { NO_BOUNDS, SwipeCard, type DeckBounds, type SwipeCardHandle } from './SwipeCard';

export interface SwipeDeckProps {
  /** Top card first. */
  cards: DiscoveryPlace[];
  topCardRef: RefObject<SwipeCardHandle | null>;
  dragX: SharedValue<number>;
  isLeaving: boolean;
  onDecide: (liked: boolean, superLiked?: boolean) => void;
  /** Whether the top card shows its details. */
  detailsOpen: boolean;
  onDetailsChange: (open: boolean) => void;
  /** 0 to 1 as the top card's details open: the header and buttons fade on it. */
  detailsProgress: SharedValue<number>;
}

export function SwipeDeck({
  cards,
  topCardRef,
  dragX,
  isLeaving,
  onDecide,
  detailsOpen,
  onDetailsChange,
  detailsProgress,
}: SwipeDeckProps) {
  const deckRef = useRef<HostInstance>(null);
  const frame = useSafeAreaFrame();
  const insets = useSafeAreaInsets();
  const bounds = useSharedValue<DeckBounds>(NO_BOUNDS);

  // How far the top card may grow on each side to cover the screen, safe areas excluded.
  const measure = () =>
    deckRef.current?.measureInWindow((x, y, width, height) => {
      bounds.set({
        width,
        height,
        top: Math.max(0, y - insets.top),
        bottom: Math.max(0, frame.height - insets.bottom - (y + height)),
        left: Math.max(0, x),
        right: Math.max(0, frame.width - (x + width)),
      });
    });

  return (
    // The cards sit exactly on top of each other: the next one only shows as the top one leaves.
    <View ref={deckRef} onLayout={measure} className="flex-1">
      {cards
        .map((place, position) => (
          <SwipeCard
            key={place.id}
            ref={position === 0 ? topCardRef : undefined}
            place={place}
            position={position}
            isLeaving={isLeaving}
            dragX={dragX}
            onDecide={onDecide}
            isExpanded={position === 0 && detailsOpen}
            onExpandedChange={position === 0 ? onDetailsChange : undefined}
            bounds={bounds}
            detailsProgress={position === 0 ? detailsProgress : undefined}
          />
        ))
        // The last child is drawn on top: the top card renders last.
        .reverse()}
    </View>
  );
}
