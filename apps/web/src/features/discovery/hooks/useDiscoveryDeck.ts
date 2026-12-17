import { useGuestId } from '@/hooks/useGuestId';
import { track } from '@/lib/analytics';
import { authClient } from '@/lib/auth-client';
import { trpc, trpcClient } from '@/lib/trpc';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type ConstraintsErrors,
  type ConstraintsForm,
  EMPTY_FORM,
  formSteps,
  stepErrors,
  toConstraints,
  toTravelers,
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
/** Upward drag distance (px) past which releasing the card super likes it. */
const SUPER_LIKE_THRESHOLD = 120;
const IDLE_DRAG: DragState = { x: 0, y: 0, active: false };
/** Cache key of the "Pourquoi {ville}" texts of the result being shown. */
const SUMMARY_KEY = 'discovery-summary';

/**
 * Swipe session driven by the server: the constraints asked first, then the deck. Each swipe is
 * recorded by `discovery.swipe`, which answers with the next card; the result opens by itself
 * once the model is sure of the destination.
 * Without `initialTripId`, the trip comes from the quiz, or is created at start when a country
 * was picked (no quiz then).
 */
export function useDiscoveryDeck(initialTripId?: string) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const guestId = useGuestId();
  const [tripId, setTripId] = useState(initialTripId);

  const [form, setForm] = useState<ConstraintsForm>(EMPTY_FORM);
  // Guests are not asked for health or diet: their form has one step less.
  const isSignedIn = !!authClient.useSession().data?.user;
  const steps = formSteps(isSignedIn);
  const [stepIndex, setStepIndex] = useState(0);
  const formStepIndex = Math.min(stepIndex, steps.length - 1);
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
  /** Back to the deck after "Pas cette ville" on the result: why, until the next swipe. */
  const [rejectedCity, setRejectedCity] = useState<string | null>(null);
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
        });
        setSessionId(data.sessionId);
        setDeck(data.cards);
        setProgress(data.progress);
      },
    }),
  );
  const createTrip = useMutation(trpc.onboarding.startDirectTrip.mutationOptions());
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
  // A mutation (it calls the AI and writes), cached here once per opening, never refetched.
  const summaryQuery = useQuery({
    queryKey: [SUMMARY_KEY, sessionId, selected?.cityId],
    queryFn: () =>
      trpcClient.discovery.summary.mutate({
        sessionId: sessionId ?? '',
        cityId: selected?.cityId ?? 0,
      }),
    enabled: showResult && !!sessionId && !!selected && selected.summary === null,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const summary: SummaryState = {
    text: selected?.summary ?? summaryQuery.data?.text ?? null,
    isError: summaryQuery.isError,
    retry: () => summaryQuery.refetch(),
  };

  // Everything the itinerary needs was asked before the swipe: it is built right away.
  const generate = useMutation(
    trpc.discovery.generateItinerary.mutationOptions({
      onSuccess: (data) => {
        queryClient.invalidateQueries({ queryKey: trpc.user.getTrips.queryKey() });
        navigate({ to: '/trip/$tripId', params: { tripId: data.tripId } });
      },
    }),
  );
  const save = useMutation(
    trpc.discovery.saveDestination.mutationOptions({
      onSuccess: (data) => {
        const rank = (destinations?.findIndex((d) => d.cityId === selected?.cityId) ?? 0) + 1;
        track('discovery_trip_saved', { likes, skips, rank });
        queryClient.invalidateQueries({ queryKey: trpc.group.getMyGroupTrips.queryKey() });
        generate.mutate({ tripId: data.tripId });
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
      queryClient.removeQueries({ queryKey: [SUMMARY_KEY] });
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

  /** `superLiked`: a like that weighs more in the model ("ce lieu me plaît beaucoup"). */
  const commitSwipe = useCallback(
    (liked: boolean, superLiked = false) => {
      if (!topItem || leaving || !sessionId) return;
      const position = likes + skips + 1;
      const rest = deck.slice(1);
      swipe.mutate({
        sessionId,
        placeId: topItem.id,
        liked,
        superLiked: liked && superLiked,
        viewDurationMs: Date.now() - shownAtRef.current,
        detailOpened: lookedAt.current.has(topItem.id),
        reason: topItem.reason,
        upcomingIds: rest.map((item) => item.id),
      });

      const nextLikes = liked ? likes + 1 : likes;
      track('discovery_card_swiped', {
        liked,
        super_liked: liked && superLiked,
        position,
        likes: nextLikes,
        place_id: topItem.id,
        city: topItem.city,
        reason: topItem.reason,
      });
      if (liked) setLikes(nextLikes);
      else setSkips((s) => s + 1);
      setRejectedCity(null);

      setLeaving(liked ? (superLiked ? 'superlike' : 'like') : 'skip');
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

  /**
   * "Pas cette ville" on the result: the city leaves the session. While another city still
   * reaches the threshold (or the swipes are over), the result shows the new proposals; else
   * the user swipes again, and the result opens by itself once a city reaches it.
   */
  function rejectDestination() {
    if (!sessionId || !selected || veto.isPending) return;
    const { cityId, city } = selected;
    const rank = (destinations?.findIndex((d) => d.cityId === cityId) ?? 0) + 1;
    const rest = deck.filter((item) => item.cityId !== cityId);
    setDeck(rest);
    veto.mutate(
      {
        sessionId,
        cityId,
        upcomingIds: rest.map((item) => item.id),
        count: Math.max(0, DECK_SIZE - rest.length),
      },
      {
        onSuccess: (data) => {
          track('discovery_destination_rejected', {
            city,
            rank,
            back_to_swipe: !data.progress.ready,
          });
          setSelectedCityId(null);
          if (data.progress.ready) {
            queryClient.invalidateQueries({
              queryKey: trpc.discovery.result.queryKey({ sessionId }),
            });
            queryClient.removeQueries({ queryKey: [SUMMARY_KEY] });
          } else {
            resultOpenedOnce.current = false;
            setRejectedCity(city);
            setShowResult(false);
          }
        },
      },
    );
  }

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
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        commitSwipe(true, true);
      }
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

    if (-drag.y > SUPER_LIKE_THRESHOLD && -drag.y > Math.abs(drag.x)) commitSwipe(true, true);
    else if (drag.x > SWIPE_THRESHOLD) commitSwipe(true);
    else if (drag.x < -SWIPE_THRESHOLD) commitSwipe(false);
    else setDrag(IDLE_DRAG);
  }
  function onPointerCancel() {
    dragStart.current = null;
    setDrag(IDLE_DRAG);
  }

  /** Leaves the session: back to the first step of the form, answers kept (`restart` relaunches). */
  function resetSession() {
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
    setRejectedCity(null);
    save.reset();
    generate.reset();
  }

  /** Nothing liked: back to the form to change the dates, the budget or the destination. */
  function editCriteria() {
    track('discovery_restarted', { swipes: likes + skips, edit_criteria: true });
    resetSession();
    setStepIndex(0);
  }

  /** A new session with the same constraints. */
  function restart() {
    track('discovery_restarted', { swipes: likes + skips });
    resetSession();
    if (tripId) {
      start.mutate({
        tripId,
        constraints: toConstraints(form).constraints,
        travelers: toTravelers(form, isSignedIn).travelers,
      });
    }
  }

  /** Checks the answers: false (errors shown) when one is wrong. */
  function checkForm() {
    // The first step with a wrong answer is shown again, with its errors.
    const wrongIndex = steps.findIndex((step) => Object.keys(stepErrors(form, step)).length > 0);
    if (wrongIndex === -1) {
      setFormErrors({});
      return true;
    }
    setStepIndex(wrongIndex);
    setFormErrors(stepErrors(form, steps[wrongIndex]));
    return false;
  }

  /** The next step of the form, once the answers of this one are right. */
  function nextFormStep() {
    const errors = stepErrors(form, steps[formStepIndex]);
    setFormErrors(errors);
    if (Object.keys(errors).length === 0) setStepIndex(formStepIndex + 1);
  }

  function previousFormStep() {
    setFormErrors({});
    setStepIndex(Math.max(formStepIndex - 1, 0));
  }

  /**
   * Starts the session with the answers, on `forTripId` (the trip the quiz just made) or the
   * trip already known; without either, a trip is created first.
   */
  function startSession(forTripId?: string) {
    if (!checkForm()) return;
    const { constraints } = toConstraints(form);
    const { travelers } = toTravelers(form, isSignedIn);
    const id = forTripId ?? tripId;
    if (id) {
      setTripId(id);
      start.mutate({ tripId: id, constraints, travelers });
      return;
    }
    createTrip.mutate(
      { guestId },
      {
        onSuccess: (data) => {
          setTripId(data.tripId);
          start.mutate({ tripId: data.tripId, constraints, travelers });
        },
      },
    );
  }

  const saveState: SaveState = {
    isPending: save.isPending || generate.isPending,
    isError: save.isError || generate.isError,
  };
  const isWaitingForCards = deck.length === 0 && (swipe.isPending || veto.isPending);
  // The next card never came: an error to retry, not the end of the deck.
  const cardsFailed = deck.length === 0 && !isWaitingForCards && (swipe.isError || veto.isError);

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
    /** No country picked: the swipe finds the destination, the quiz gives it a head start. */
    needsQuiz: form.country === null,
    formStep: {
      key: steps[formStepIndex],
      index: formStepIndex,
      count: steps.length,
      isLast: formStepIndex === steps.length - 1,
    },
    nextFormStep,
    previousFormStep,
    checkForm,
    startSession,
    isStarting: createTrip.isPending || start.isPending,
    // Never the server's message: it can be a technical one.
    startError:
      start.isError || createTrip.isError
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
    noMoreCards: !!sessionId && deck.length === 0 && !isWaitingForCards && !cardsFailed,
    cardsFailed,
    /** Replays the failed request: the server records a swipe only once. */
    retryCards: () => {
      if (swipe.isError && swipe.variables) swipe.mutate(swipe.variables);
      else if (veto.isError && veto.variables) veto.mutate(veto.variables);
    },
    likeStamp: drag.x > 20 ? Math.min(drag.x / SWIPE_THRESHOLD, 1) : 0,
    skipStamp: drag.x < -20 ? Math.min(-drag.x / SWIPE_THRESHOLD, 1) : 0,
    superLikeStamp:
      drag.y < -20 && -drag.y > Math.abs(drag.x) ? Math.min(-drag.y / SUPER_LIKE_THRESHOLD, 1) : 0,
    commitSwipe,
    vetoTopCity,
    restart,
    editCriteria,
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
    rejectDestination,
    rejectState: { isPending: veto.isPending, isError: veto.isError && showResult },
    /** The city turned down on the result when no other one reached the threshold. */
    rejectedCity,
    saveTrip: () => {
      if (sessionId && selected) save.mutate({ sessionId, cityId: selected.cityId });
    },
    saveState,
  };
}
