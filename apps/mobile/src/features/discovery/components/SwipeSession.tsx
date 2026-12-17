import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { Pressable } from 'react-native';

import { placePhotos } from '@/domain/place';
import { track } from '@/lib/analytics';
import { ErrorState, Text } from '@/ui';

import { useDestinationResult } from '../hooks/useDestinationResult';
import type { StartedSession } from '../hooks/useDiscoverySession';
import { useSwipeDeck, type SwipeCounts } from '../hooks/useSwipeDeck';
import { DeckFinished } from './DeckFinished';
import { DeckHeader } from './DeckHeader';
import { ResultSheet } from './ResultSheet';
import { SkeletonCard } from './SkeletonCard';
import { SwipeActions } from './SwipeActions';
import { SwipeDeck } from './SwipeDeck';

export interface SwipeSessionProps {
  session: StartedSession;
  /** Back to the constraints, for a new session. */
  onRestart: () => void;
  /** False when the user picked the city: "Pas cette ville" makes no sense there. */
  canVeto: boolean;
}

/** The deck of a started session: cards chosen by the server, then the 3 destinations. */
export function SwipeSession({ session, onRestart, canVeto }: SwipeSessionProps) {
  // The result opens by itself the first time the model is sure of the destination.
  const openResult = (counts: SwipeCounts) => result.openOnGoal(counts);
  const deck = useSwipeDeck(session, { onReady: openResult });
  const result = useDestinationResult(
    session.sessionId,
    { likes: deck.likeCount, skips: deck.swipeCount - deck.likeCount },
    deck.progress.confidence,
  );
  const { detailsOpen, topCard } = deck;
  // Open details take the whole screen: the card grows over the header and the buttons,
  // which fade out early in the same motion (the buttons are drawn above the card).
  const detailsProgress = useSharedValue(0);
  const chromeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(detailsProgress.get(), [0, 0.3], [1, 0], Extrapolation.CLAMP),
  }));
  const chromeTouches = detailsOpen && !deck.isFinished ? 'none' : 'auto';
  const photos = session.cards.slice(0, 2).flatMap((place) => placePhotos(place).slice(0, 1));
  const isPlaying = !deck.isFinished && !deck.hasFailed && !deck.isWaiting;

  /** "Pas cette ville" on the result: new proposals, or back to the deck when none qualifies. */
  const rejectDestination = () => {
    const { selected } = result;
    if (!selected) return;
    const rank = result.destinations.findIndex((d) => d.cityId === selected.cityId) + 1;
    deck.rejectCity(selected.cityId, selected.city, (ready) => {
      track('discovery_destination_rejected', {
        city: selected.city,
        rank,
        back_to_swipe: !ready,
      });
      if (ready) result.refresh();
      else result.close();
    });
  };

  const restart = () => {
    track('discovery_restarted', { swipes: deck.swipeCount });
    onRestart();
  };

  return (
    <>
      <Animated.View style={chromeStyle} pointerEvents={chromeTouches}>
        <DeckHeader
          progress={deck.progress.value}
          ready={deck.progress.ready}
          likeCount={deck.progressLikeCount}
          onShowResult={result.open}
        />
      </Animated.View>

      {deck.hasFailed ? (
        <ErrorState
          className="flex-1 rounded-card border border-brand/15 bg-surface"
          title="Impossible de charger la suite"
          onRetry={deck.retry}
        />
      ) : deck.isWaiting ? (
        <SkeletonCard />
      ) : deck.isFinished ? (
        <DeckFinished
          seenCount={deck.swipeCount}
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
            onSuperLike={deck.superLike}
            onDetails={deck.toggleDetails}
            disabled={!isPlaying || deck.isLeaving}
            dragX={deck.dragX}
          />
        </Animated.View>
      )}

      {isPlaying && (
        // Fixed height: the deck keeps its size when the hint turns into "not this city". The
        // offer link is in the card's details.
        <Animated.View
          style={chromeStyle}
          pointerEvents={chromeTouches}
          className="h-11 items-center justify-center"
        >
          {deck.rejectedCity ? (
            <Text variant="caption" className="text-center">
              {`Plus de ${deck.rejectedCity} : swipe encore un peu`}
            </Text>
          ) : deck.swipeCount === 0 || !topCard?.city || !canVeto ? (
            <Text variant="caption">Glisse la photo vers le haut pour les détails</Text>
          ) : (
            // After the first card, the hint gives way to "not this city": the city is never
            // shown nor proposed again in this session.
            <Pressable
              role="button"
              onPress={deck.vetoTopCity}
              disabled={deck.isLeaving}
              hitSlop={8}
              className="active:opacity-80"
            >
              <Text
                variant="label"
                tone="brand"
                className="text-control underline"
                numberOfLines={1}
              >
                Pas {topCard.city}, merci
              </Text>
            </Pressable>
          )}
        </Animated.View>
      )}

      <ResultSheet
        result={result}
        likeCount={deck.likeCount}
        onRestart={restart}
        onReject={rejectDestination}
        isRejecting={deck.isRejecting}
        rejectFailed={deck.rejectFailed}
      />
    </>
  );
}
