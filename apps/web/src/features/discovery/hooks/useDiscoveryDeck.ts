import { track } from '@/lib/analytics';
import { trpc } from '@/lib/trpc';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type ConstraintsErrors,
  type ConstraintsForm,
  EMPTY_FORM,
  toConstraints,
} from '../lib/constraints';
import { appendCards, DECK_SIZE } from '../lib/deck';
import { photosOf } from '../lib/item';
import type {
  DiscoveryItem,
  DragState,
  LeavingDirection,
  SaveState,
  SessionProgress,
  SummaryState,
} from '../types';

/** Horizontal drag distance (px) past which releasing the card swipes it. */
const SWIPE_THRESHOLD = 110;
const IDLE_DRAG: DragState = { x: 0, y: 0, active: false };

/**
 * Swipe session driven by the server: the constraints asked first, then the deck. Each swipe is
 * recorded by `discovery.swipe`, which answers with the next card; the result opens by itself
 * once the model is sure of the destination.
 */
export function useDiscoveryDeck(tripId: string) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<ConstraintsForm>(EMPTY_FORM);
  // The countries and cities that can be picked in the constraints form.
  const pickable = useQuery(trpc.discovery.destinations.queryOptions());
  const [formErrors, setFormErrors] = useState<ConstraintsErrors>({});
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [deck, setDeck] = useState<DiscoveryItem[]>([]);
  const [progress, setProgress] = useState<SessionProgress | null>(null);
  const [likes, setLikes] = useState(0);
  const [skips, setSkips] = useState(0);
  const [drag, setDrag] = useState<DragState>(IDLE_DRAG);
  const [leaving, setLeaving] = useState<null | LeavingDirection>(null);
  const [detail, setDetail] = useState<DiscoveryItem | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [selectedCityId, setSelectedCityId] = useState<number | null>(null);
  /** Cards whose details or photos were looked at: a sign of interest the model reads. */
  const lookedAt = useRef(new Set<string>());
  const resultOpenedOnce = useRef(false);

  // On the options, not on `mutate`: callbacks given to `mutate` only run for the latest call,
  // and the card answered to an earlier swipe would be lost when two are in flight.
  const onNextCards = (
    data: { cards: DiscoveryItem[]; progress: SessionProgress },
    input: { sessionId: string },
  ) => {
    // An answer to the session before "Recommencer" has nothing to add to this one.
    if (input.sessionId !== sessionId) return;
    setDeck((current) => appendCards(current, data.cards));
    // Answers can cross on a slow network: an older progress (fewer swipes) never wins.
    setProgress((current) =>
      !current || data.progress.swipes >= current.swipes ? data.progress : current,
    );
  };

  const start = useMutation(
    trpc.discovery.start.mutationOptions({
      onSuccess: (data, { constraints }) => {
        track('discovery_session_started', {
          has_month: constraints.startDate !== null,
          has_duration: constraints.durationDays !== null,
          has_budget: constraints.budgetEur !== null,
          has_departure: constraints.departure !== null,
        });
        setSessionId(data.sessionId);
        setDeck(data.cards);
        setProgress(data.progress);
      },
    }),
  );
  const swipe = useMutation(trpc.discovery.swipe.mutationOptions({ onSuccess: onNextCards }));
  const veto = useMutation(trpc.discovery.vetoCity.mutationOptions({ onSuccess: onNextCards }));

  const resultQuery = useQuery({
    ...trpc.discovery.result.queryOptions({ sessionId: sessionId ?? '' }),
    enabled: showResult && !!sessionId,
  });
  const destinations = resultQuery.data?.destinations;
  // The first city is selected until the user picks another one.
  const selected =
    destinations?.find((d) => d.cityId === selectedCityId) ?? destinations?.at(0) ?? null;
  // "Pourquoi {ville}" is written by the AI on first opening (1 to 3 s), then kept by the API.
  const summaryQuery = useQuery({
    ...trpc.discovery.summary.queryOptions({
      sessionId: sessionId ?? '',
      cityId: selected?.cityId ?? 0,
    }),
    enabled: showResult && !!sessionId && !!selected && selected.summary === null,
    staleTime: Infinity,
  });
  const summary: SummaryState = {
    text: selected?.summary ?? summaryQuery.data?.text ?? null,
    isError: summaryQuery.isError,
    retry: () => summaryQuery.refetch(),
  };

  const save = useMutation(
    trpc.discovery.saveDestination.mutationOptions({
      onSuccess: (data) => {
        const rank = (destinations?.findIndex((d) => d.cityId === selected?.cityId) ?? 0) + 1;
        track('discovery_trip_saved', { likes, skips, rank });
        queryClient.invalidateQueries({ queryKey: trpc.group.getMyGroupTrips.queryKey() });
        navigate({ to: '/trip/configure', search: { tripId: data.tripId } });
      },
    }),
  );

  const openResult = useCallback(
    (trigger: 'goal' | 'manual') => {
      if (!sessionId) return;
      track('discovery_result_viewed', {
        likes,
        skips,
        trigger,
        confidence: Math.round((progress?.confidence ?? 0) * 100) / 100,
      });
      // Fresh result and texts for the swipes made since the last opening.
      queryClient.invalidateQueries({ queryKey: trpc.discovery.result.queryKey({ sessionId }) });
      queryClient.removeQueries({ queryKey: trpc.discovery.summary.queryKey() });
      setSelectedCityId(null);
      setShowResult(true);
    },
    [sessionId, likes, skips, progress?.confidence, queryClient],
  );

  // Opens the result by itself the first time the model is sure.
  useEffect(() => {
    if (progress?.ready && !resultOpenedOnce.current && !leaving) {
      resultOpenedOnce.current = true;
      openResult('goal');
    }
  }, [progress?.ready, leaving, openResult]);

  const shownAtRef = useRef<number>(0);
  const topItem = deck.at(0);
  useEffect(() => {
    shownAtRef.current = Date.now();
  }, [topItem?.id]);

  const commitSwipe = useCallback(
    (liked: boolean) => {
      if (!topItem || leaving || !sessionId) return;
      const position = likes + skips + 1;
      const rest = deck.slice(1);
      swipe.mutate({
        sessionId,
        placeId: topItem.id,
        liked,
        viewDurationMs: Date.now() - shownAtRef.current,
        detailOpened: lookedAt.current.has(topItem.id),
        reason: topItem.reason,
        upcomingIds: rest.map((item) => item.id),
      });

      const nextLikes = liked ? likes + 1 : likes;
      track('discovery_card_swiped', {
        liked,
        position,
        likes: nextLikes,
        place_id: topItem.id,
        city: topItem.city,
        reason: topItem.reason,
      });
      if (liked) setLikes(nextLikes);
      else setSkips((s) => s + 1);

      setLeaving(liked ? 'like' : 'skip');
      window.setTimeout(() => {
        setLeaving(null);
        setDrag(IDLE_DRAG);
        setPhotoIndex(0);
        setDeck((current) => current.filter((item) => item.id !== topItem.id));
      }, 300);
    },
    [topItem, leaving, sessionId, likes, skips, deck, swipe],
  );

  /** "Pas cette ville": the top card's city never comes back. */
  const vetoTopCity = useCallback(() => {
    if (!topItem || leaving || !sessionId) return;
    track('discovery_city_vetoed', { city: topItem.city, position: likes + skips + 1 });
    const rest = deck.filter((item) => item.cityId !== topItem.cityId);
    setDeck(rest);
    setPhotoIndex(0);
    veto.mutate({
      sessionId,
      cityId: topItem.cityId,
      upcomingIds: rest.map((item) => item.id),
      count: Math.max(0, DECK_SIZE - rest.length),
    });
  }, [topItem, leaving, sessionId, deck, likes, skips, veto]);

  const openDetail = useCallback(
    (item: DiscoveryItem) => {
      lookedAt.current.add(item.id);
      track('discovery_card_detail_opened', { position: likes + skips + 1 });
      setDetail(item);
    },
    [likes, skips],
  );

  // ── Keyboard ──
  useEffect(() => {
    if (!sessionId) return;
    function onKey(e: KeyboardEvent) {
      if (detail) {
        if (e.key === 'Escape') setDetail(null);
        return;
      }
      if (showResult) {
        if (e.key === 'Escape') setShowResult(false);
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'l') commitSwipe(true);
      if (e.key === 'ArrowLeft' || e.key === 's') commitSwipe(false);
      if (e.key === ' ') {
        e.preventDefault();
        if (likes > 0) openResult('manual');
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sessionId, commitSwipe, openResult, detail, showResult, likes]);

  // ── Pointer drag on top card ──
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (leaving) return;
    dragStart.current = { x: e.clientX, y: e.clientY };
    moved.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragStart.current) return;
    const x = e.clientX - dragStart.current.x;
    const y = e.clientY - dragStart.current.y;
    if (Math.abs(x) > 6 || Math.abs(y) > 6) moved.current = true;
    if (moved.current) setDrag({ x, y, active: true });
  }
  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragStart.current) return;
    dragStart.current = null;

    // A tap (no drag): left/right edges browse the photos, the rest opens the details.
    if (!moved.current) {
      if (!topItem) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / rect.width;
      const photoCount = photosOf(topItem).length;
      if (photoCount > 1 && (ratio < 0.3 || ratio > 0.7)) {
        lookedAt.current.add(topItem.id);
        setPhotoIndex((i) => (ratio < 0.3 ? Math.max(0, i - 1) : Math.min(photoCount - 1, i + 1)));
      } else {
        openDetail(topItem);
      }
      return;
    }

    if (drag.x > SWIPE_THRESHOLD) commitSwipe(true);
    else if (drag.x < -SWIPE_THRESHOLD) commitSwipe(false);
    else setDrag(IDLE_DRAG);
  }
  function onPointerCancel() {
    dragStart.current = null;
    setDrag(IDLE_DRAG);
  }

  /** A new session with the same constraints. */
  function restart() {
    track('discovery_restarted', { swipes: likes + skips });
    lookedAt.current.clear();
    resultOpenedOnce.current = false;
    setSessionId(null);
    setDeck([]);
    setProgress(null);
    setLikes(0);
    setSkips(0);
    setPhotoIndex(0);
    setShowResult(false);
    setDetail(null);
    save.reset();
    start.mutate({ tripId, constraints: toConstraints(form).constraints });
  }

  /** Checks the answers, then starts the session with them. */
  function startSession() {
    const { constraints, errors } = toConstraints(form);
    setFormErrors(errors);
    if (Object.keys(errors).length === 0) start.mutate({ tripId, constraints });
  }

  const saveState: SaveState = { isPending: save.isPending, isError: save.isError };
  const isWaitingForCards = deck.length === 0 && (swipe.isPending || veto.isPending);

  return {
    // Before the swipe
    hasStarted: sessionId !== null,
    form,
    setForm,
    formErrors,
    destinations: {
      data: pickable.data ?? [],
      isLoading: pickable.isPending,
      hasFailed: pickable.isError,
      retry: () => pickable.refetch(),
    },
    /** The user picked the city: "Pas cette ville" makes no sense. The form is fixed while swiping. */
    isCityPicked: form.cityId !== null,
    startSession,
    isStarting: start.isPending,
    // Never the server's message: it can be a technical one.
    startError: start.isError
      ? 'Impossible de lancer la session pour le moment. Réessaie dans un instant.'
      : null,
    // The deck
    stack: deck.slice(0, DECK_SIZE),
    topItem,
    photoIndex,
    drag,
    leaving,
    pointerHandlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
    progress,
    likes,
    skips,
    isWaitingForCards,
    noMoreCards: !!sessionId && deck.length === 0 && !isWaitingForCards,
    likeStamp: drag.x > 20 ? Math.min(drag.x / SWIPE_THRESHOLD, 1) : 0,
    skipStamp: drag.x < -20 ? Math.min(-drag.x / SWIPE_THRESHOLD, 1) : 0,
    commitSwipe,
    vetoTopCity,
    restart,
    detail,
    openDetail,
    closeDetail: () => setDetail(null),
    // The result
    showResult,
    triggerResult: () => openResult('manual'),
    closeResult: () => setShowResult(false),
    resultQuery,
    selected,
    summary,
    selectCity: setSelectedCityId,
    saveTrip: () => {
      if (sessionId && selected) save.mutate({ sessionId, cityId: selected.cityId });
    },
    saveState,
  };
}
