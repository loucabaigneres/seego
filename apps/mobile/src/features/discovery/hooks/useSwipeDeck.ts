import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';

import { track } from '@/lib/analytics';
import { trpc, type RouterOutputs } from '@/lib/trpc';

import type { SwipeCardHandle } from '../components/SwipeCard';
import { appendCards, DECK_SIZE, visibleCards, withoutCity } from '../lib/deck';
import type { StartedSession } from './useDiscoverySession';

type NextCards = RouterOutputs['discovery']['swipe'];

/** How many places were liked and skipped, for the audience measurement. */
export interface SwipeCounts {
  likes: number;
  skips: number;
}

/**
 * One swipe session driven by the server: each decision is recorded by `discovery.swipe`, which
 * answers with the next card chosen with it. `onReady` runs when the model becomes sure.
 */
export function useSwipeDeck(
  session: StartedSession,
  { onReady }: { onReady?: (counts: SwipeCounts) => void } = {},
) {
  const { sessionId } = session;
  const [deck, setDeck] = useState(session.cards);
  const [progress, setProgress] = useState(session.progress);
  const [likeCount, setLikeCount] = useState(0);
  const [swipeCount, setSwipeCount] = useState(0);
  const topCardRef = useRef<SwipeCardHandle>(null);
  /** Horizontal drag of the top card, read by the action buttons. */
  const dragX = useSharedValue(0);
  /** Decision of the card flying out, null when none: its like counts before it lands. */
  const [leaving, setLeaving] = useState<'like' | 'skip' | 'superlike' | null>(null);
  const isLeaving = leaving !== null;
  const shownAt = useRef(0);
  /** Cards whose details were opened: a sign of interest the model reads. */
  const lookedAt = useRef(new Set<string>());
  /** Back to the deck after "Pas cette ville" on the result: why, until the next decision. */
  const [rejectedCity, setRejectedCity] = useState<string | null>(null);

  // On the options, not on `mutate`: callbacks given to `mutate` only run for the latest call,
  // and the card answered to an earlier swipe would be lost when two are in flight.
  const onNextCards = (data: NextCards) => {
    setDeck((current) => appendCards(current, data.cards));
    // Answers can cross on a slow network: an older progress (fewer swipes) never wins.
    setProgress((current) => (data.progress.swipes >= current.swipes ? data.progress : current));
    if (data.progress.ready && !progress.ready) {
      // The answer can come before the card is gone: its like is counted already.
      const likes = likeCount + (leaving === 'like' || leaving === 'superlike' ? 1 : 0);
      onReady?.({ likes, skips: data.progress.swipes - likes });
    }
  };
  const swipe = useMutation(trpc.discovery.swipe.mutationOptions({ onSuccess: onNextCards }));
  const veto = useMutation(trpc.discovery.vetoCity.mutationOptions({ onSuccess: onNextCards }));

  const cards = visibleCards(deck);
  const topCard = cards.at(0);
  const topCardId = topCard?.id;
  // Keyed by card: the next card arrives closed, whatever the last one was.
  const [openDetailsId, setOpenDetailsId] = useState<string | null>(null);

  // Times how long the top card stays on screen (`viewDurationMs`).
  useEffect(() => {
    shownAt.current = Date.now();
  }, [topCardId]);

  /**
   * Single entry point for a decision: drag, buttons and screen reader actions all end here.
   * `superLiked`: a like that weighs more in the model ("ce lieu me plaît beaucoup").
   */
  const decide = (liked: boolean, superLiked = false) => {
    const card = topCardRef.current;
    if (!topCard || !card || isLeaving) return;
    const direction = liked ? (superLiked ? 'superlike' : 'like') : 'skip';

    track('discovery_card_swiped', {
      liked,
      super_liked: liked && superLiked,
      position: swipeCount + 1,
      likes: likeCount + (liked ? 1 : 0),
      place_id: topCard.id,
      city: topCard.city,
      reason: topCard.reason,
    });
    swipe.mutate({
      sessionId,
      placeId: topCard.id,
      liked,
      superLiked: liked && superLiked,
      viewDurationMs: Date.now() - shownAt.current,
      detailOpened: lookedAt.current.has(topCard.id),
      reason: topCard.reason,
      upcomingIds: deck.slice(1).map((place) => place.id),
    });
    setLeaving(direction);
    setRejectedCity(null);
    card.flyOut(direction, () => {
      dragX.set(0);
      setLeaving(null);
      setDeck((current) => current.filter((place) => place.id !== topCard.id));
      setSwipeCount((count) => count + 1);
      if (liked) setLikeCount((count) => count + 1);
    });
  };

  /** "Pas cette ville": the top card's city never comes back. */
  const vetoTopCity = () => {
    if (!topCard || isLeaving) return;
    track('discovery_city_vetoed', { city: topCard.city, position: swipeCount + 1 });
    const rest = withoutCity(deck, topCard.cityId);
    setDeck(rest);
    veto.mutate({
      sessionId,
      cityId: topCard.cityId,
      upcomingIds: rest.map((place) => place.id),
      count: Math.max(0, DECK_SIZE - rest.length),
    });
  };

  /**
   * "Pas cette ville" on the result: the city leaves the session. `onDone(ready)`: true while
   * another city still reaches the threshold (or the swipes are over), false to swipe again.
   */
  const rejectCity = (cityId: number, city: string, onDone: (ready: boolean) => void) => {
    if (veto.isPending) return;
    const rest = withoutCity(deck, cityId);
    setDeck(rest);
    veto.mutate(
      {
        sessionId,
        cityId,
        upcomingIds: rest.map((place) => place.id),
        count: Math.max(0, DECK_SIZE - rest.length),
      },
      {
        onSuccess: (data) => {
          if (!data.progress.ready) setRejectedCity(city);
          onDone(data.progress.ready);
        },
      },
    );
  };

  const isWaiting = deck.length === 0 && (swipe.isPending || veto.isPending);
  const hasFailed = deck.length === 0 && !isWaiting && (swipe.isError || veto.isError);

  return {
    sessionId,
    cards,
    topCard,
    progress,
    likeCount,
    /** Likes shown by the header: moves on the tap, not 320 ms later when the card is gone. */
    progressLikeCount: likeCount + (leaving === 'like' || leaving === 'superlike' ? 1 : 0),
    swipeCount,
    isWaiting,
    hasFailed,
    /** Replays the failed request: the server records a swipe only once. */
    retry: () => {
      if (swipe.isError && swipe.variables) swipe.mutate(swipe.variables);
      else if (veto.variables) veto.mutate(veto.variables);
    },
    isFinished: deck.length === 0 && !isWaiting && !hasFailed,
    isLeaving,
    topCardRef,
    dragX,
    decide,
    like: () => decide(true),
    superLike: () => decide(true, true),
    skip: () => decide(false),
    vetoTopCity,
    rejectCity,
    isRejecting: veto.isPending,
    rejectFailed: veto.isError,
    rejectedCity,
    detailsOpen: !!topCardId && openDetailsId === topCardId,
    setDetailsOpen: (open: boolean) => {
      if (open && topCardId) {
        lookedAt.current.add(topCardId);
        if (openDetailsId !== topCardId)
          track('discovery_card_detail_opened', { position: swipeCount + 1 });
      }
      setOpenDetailsId(open ? (topCardId ?? null) : null);
    },
    toggleDetails: () => topCardRef.current?.toggleDetails(),
  };
}
