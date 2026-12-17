import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { placePhotos } from '@/domain/place';

import { useDestinationResult } from '../hooks/useDestinationResult';
import { useSwipeDeck } from '../hooks/useSwipeDeck';
import type { Swipe } from '../lib/deck';
import type { DiscoveryPlace } from '../lib/discovery-place';
import { DeckFinished } from './DeckFinished';
import { DeckHeader } from './DeckHeader';
import { ResultSheet } from './ResultSheet';
import { SwipeActions } from './SwipeActions';
import { SwipeDeck } from './SwipeDeck';

/** The deck once the feed is loaded: the session starts with these places. */
export function SwipeSession({ tripId, places }: { tripId: string; places: DiscoveryPlace[] }) {
  // The deck opens the result on its 10th like, and the result reads the deck's swipes.
  const openResult = (swipes: Swipe[]) => result.openOnGoal(swipes);
  const deck = useSwipeDeck(places, { onLikeGoal: openResult });
  const result = useDestinationResult(tripId, deck.swipes);
  const detailsOpen = deck.detailsOpen;
  // Open details take the whole screen: the card grows over the header and the buttons,
  // which fade out early in the same motion (the buttons are drawn above the card).
  const detailsProgress = useSharedValue(0);
  const chromeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(detailsProgress.get(), [0, 0.3], [1, 0], Extrapolation.CLAMP),
  }));
  const chromeTouches = detailsOpen && !deck.isFinished ? 'none' : 'auto';
  const photos = places.slice(0, 2).flatMap((place) => placePhotos(place).slice(0, 1));

  const restart = () => {
    deck.restart();
    result.reset();
  };

  return (
    <>
      <Animated.View style={chromeStyle} pointerEvents={chromeTouches}>
        <DeckHeader likeCount={deck.progressCount} onShowResult={result.open} />
      </Animated.View>

      {deck.isFinished ? (
        <DeckFinished
          seenCount={deck.swipes.length}
          likeCount={deck.likeCount}
          photos={photos}
          onShowResult={result.open}
          onRestart={restart}
        />
      ) : (
        <SwipeDeck
          cards={deck.cards}
          topCardRef={deck.topCardRef}
          dragX={deck.dragX}
          isLeaving={deck.isLeaving}
          onDecide={deck.decide}
          detailsOpen={detailsOpen}
          onDetailsChange={deck.setDetailsOpen}
          detailsProgress={detailsProgress}
        />
      )}

      {!deck.isFinished && (
        <Animated.View style={chromeStyle} pointerEvents={chromeTouches}>
          <SwipeActions
            onSkip={deck.skip}
            onLike={deck.like}
            onDetails={deck.toggleDetails}
            disabled={deck.isLeaving}
            dragX={deck.dragX}
          />
        </Animated.View>
      )}

      <ResultSheet
        result={result}
        likeCount={deck.likeCount}
        seenCount={deck.swipes.length}
        onRestart={restart}
      />
    </>
  );
}
