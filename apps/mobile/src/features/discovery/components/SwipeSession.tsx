import * as WebBrowser from 'expo-web-browser';
import { Pressable, View } from 'react-native';

import { offerHost, placePhotos } from '@/domain/place';
import { colors } from '@seego/ui';
import { ErrorState, Text } from '@/ui';
import { ArrowSquareOutIcon } from '@/ui/icons';

import { useDestinationResult } from '../hooks/useDestinationResult';
import type { StartedSession } from '../hooks/useDiscoverySession';
import { useSwipeDeck } from '../hooks/useSwipeDeck';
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
  const openResult = () => result.open();
  const deck = useSwipeDeck(session, { onReady: openResult });
  const result = useDestinationResult(session.sessionId);
  const { detailsOpen, topCard } = deck;
  const offerUrl = detailsOpen ? (topCard?.url ?? null) : null;
  const host = offerHost(offerUrl);
  const photos = session.cards.slice(0, 2).flatMap((place) => placePhotos(place).slice(0, 1));
  const isPlaying = !deck.isFinished && !deck.hasFailed && !deck.isWaiting;

  /** "Pas cette ville" on the result: new proposals, or back to the deck when none qualifies. */
  const rejectDestination = () => {
    const { selected } = result;
    if (!selected) return;
    deck.rejectCity(selected.cityId, selected.city, (ready) => {
      if (ready) result.open();
      else result.close();
    });
  };

  return (
    <>
      <DeckHeader
        progress={deck.progress.value}
        ready={deck.progress.ready}
        likeCount={deck.progressLikeCount}
        onShowResult={result.open}
      />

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
          onRestart={onRestart}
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
        />
      )}

      {!deck.isFinished && (
        <SwipeActions
          onSkip={deck.skip}
          onLike={deck.like}
          onSuperLike={deck.superLike}
          onDetails={deck.toggleDetails}
          disabled={!isPlaying || deck.isLeaving}
          detailsOpen={detailsOpen}
          dragX={deck.dragX}
        />
      )}

      {isPlaying && (
        // Fixed height: the deck keeps its size when the hint turns into a link.
        <View className="h-11 items-center justify-center">
          {deck.rejectedCity ? (
            <Text variant="caption" className="text-center">
              {`Plus de ${deck.rejectedCity} : swipe encore un peu`}
            </Text>
          ) : offerUrl ? (
            <Pressable
              role="link"
              onPress={() => WebBrowser.openBrowserAsync(offerUrl)}
              hitSlop={8}
              className="flex-row items-center gap-1.5 active:opacity-80"
            >
              <Text variant="label" tone="brand" className="text-control" numberOfLines={1}>
                {host ? `Voir l’offre sur ${host}` : 'Voir l’offre'}
              </Text>
              <ArrowSquareOutIcon size={16} color={colors.brand} />
            </Pressable>
          ) : deck.swipeCount === 0 || !topCard?.city || !canVeto ? (
            !detailsOpen && (
              <Text variant="caption">Glisse la photo vers le haut pour les détails</Text>
            )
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
              <Text variant="label" tone="brand" className="text-control underline" numberOfLines={1}>
                Pas {topCard.city}, merci
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <ResultSheet
        result={result}
        likeCount={deck.likeCount}
        onRestart={onRestart}
        onReject={rejectDestination}
        isRejecting={deck.isRejecting}
        rejectFailed={deck.rejectFailed}
      />
    </>
  );
}
