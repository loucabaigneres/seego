import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';

import { trpc, type RouterOutputs } from '@/lib/trpc';

import type { SwipeCardHandle } from '../components/SwipeCard';
import { appendCards, DECK_SIZE, visibleCards, withoutCity } from '../lib/deck';
import type { StartedSession } from './useDiscoverySession';

type NextCards = RouterOutputs['discovery']['swipe'];

/**
 * One swipe session driven by the server: each decision is recorded by `discovery.swipe`, which
 * answers with the next card chosen with it. `onReady` runs when the model becomes sure.
 */
export function useSwipeDeck(session: StartedSession, { onReady }: { onReady?: () => void } = {}) {
  const { sessionId } = session;
  const [deck, setDeck] = useState(session.cards);
  const [progress, setProgress] = useState(session.progress);
  const [likeCount, setLikeCount] = useState(0);
  const [swipeCount, setSwipeCount] = useState(0);
  const topCardRef = useRef<SwipeCardHandle>(null);
  /** Horizontal drag of the top card, read by the action buttons. */
  const dragX = useSharedValue(0);
  /** Decision of the card flying out, null when none: its like counts before it lands. */
  const [leaving, setLeaving] = useState<'like' | 'skip' | null>(null);
  const isLeaving = leaving !== null;
  const shownAt = useRef(0);
  /** Cards whose details were opened: a sign of interest the model reads. */
  const lookedAt = useRef(new Set<string>());

  // On the options, not on `mutate`: callbacks given to `mutate` only run for the latest call,
  // and the card answered to an earlier swipe would be lost when two are in flight.
  const onNextCards = (data: NextCards) => {
    setDeck((current) => appendCards(current, data.cards));
    // Answers can cross on a slow network: an older progress (fewer swipes) never wins.
    setProgress((current) => (data.progress.swipes >= current.swipes ? data.progress : current));
    if (data.progress.ready && !progress.ready) onReady?.();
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

  /** Single entry point for a decision: drag, buttons and screen reader actions all end here. */
  const decide = (liked: boolean) => {
    const card = topCardRef.current;
    if (!topCard || !card || isLeaving) return;

    swipe.mutate({
      sessionId,
      placeId: topCard.id,
      liked,
      viewDurationMs: Date.now() - shownAt.current,
      detailOpened: lookedAt.current.has(topCard.id),
      reason: topCard.reason,
      upcomingIds: deck.slice(1).map((place) => place.id),
    });
    setLeaving(liked ? 'like' : 'skip');
    card.flyOut(liked ? 'like' : 'skip', () => {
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
    const rest = withoutCity(deck, topCard.cityId);
    setDeck(rest);
    veto.mutate({
      sessionId,
      cityId: topCard.cityId,
      upcomingIds: rest.map((place) => place.id),
      count: Math.max(0, DECK_SIZE - rest.length),
    });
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
    progressLikeCount: likeCount + (leaving === 'like' ? 1 : 0),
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
    skip: () => decide(false),
    vetoTopCity,
    detailsOpen: !!topCardId && openDetailsId === topCardId,
    setDetailsOpen: (open: boolean) => {
      if (open && topCardId) lookedAt.current.add(topCardId);
      setOpenDetailsId(open ? (topCardId ?? null) : null);
    },
    toggleDetails: () => topCardRef.current?.toggleDetails(),
  };
}
