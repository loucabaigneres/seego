import { track } from '@/lib/analytics';
import { authClient } from '@/lib/auth-client';
import { trpc } from '@/lib/trpc';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { moveToDay, moveWithinDay, removeFromDay } from '../lib/draftPlanning';
import { splitTripDays, toDraft } from '../lib/tripDays';
import type { Activity, Day } from '../types';

/** What the place pop-up is open for: replacing a planned place, or adding one to a day. */
export type PlaceTarget = { kind: 'replace'; place: Activity } | { kind: 'add'; day: Day };

/**
 * Trip page state: the trip itself, itinerary generation, saving to the account
 * (replayed once signed in when `pendingSave` is set), replacing, adding or moving a place and
 * editing the planning.
 */
export function useTrip(tripId: string, pendingSave?: boolean) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();

  const [showSavedBanner, setShowSavedBanner] = useState(false);

  const query = useQuery(trpc.discovery.getTrip.queryOptions({ tripId }));

  const generateMutation = useMutation(
    trpc.discovery.generateItinerary.mutationOptions({
      onSuccess: () => {
        track('itinerary_generated', { source: 'trip_page' });
        query.refetch();
      },
    }),
  );

  /** What the place pop-up is open for. */
  const [placeTarget, setPlaceTarget] = useState<PlaceTarget | null>(null);
  const closeReplace = useCallback(() => setPlaceTarget(null), []);
  const { refetch: refetchTrip } = query;
  const handleReplaced = useCallback(() => {
    track(placeTarget?.kind === 'add' ? 'activity_added' : 'activity_replaced');
    setPlaceTarget(null);
    refetchTrip();
  }, [placeTarget, refetchTrip]);

  /** "Déplacer vers…" outside edit mode: saved at once. */
  const quickMoveMutation = useMutation(
    trpc.discovery.updatePlanning.mutationOptions({
      onSuccess: () => {
        track('activity_moved');
        return query.refetch();
      },
    }),
  );

  /** Planning being edited; `null` outside edit mode. */
  const [draft, setDraft] = useState<Day[] | null>(null);

  const updatePlanningMutation = useMutation(
    trpc.discovery.updatePlanning.mutationOptions({
      onSuccess: async () => {
        track('itinerary_edited');
        await query.refetch();
        setDraft(null);
      },
    }),
  );

  const { mutate: saveToProfile, isPending: isSavingTrip } = useMutation(
    trpc.user.saveTripToAccount.mutationOptions({
      onSuccess: () => {
        track('trip_saved_to_account');
        query.refetch();
        queryClient.invalidateQueries(trpc.user.getProfile.queryFilter());
        queryClient.invalidateQueries(trpc.user.getTrips.queryFilter());
        setShowSavedBanner(true);
        setTimeout(() => setShowSavedBanner(false), 5000);
      },
    }),
  );

  const renameMutation = useMutation(
    trpc.user.renameTrip.mutationOptions({
      // Awaited so the editor closes on the new title, not the stale one.
      onSuccess: async () => {
        track('trip_renamed');
        queryClient.invalidateQueries(trpc.user.getTrips.queryFilter());
        await query.refetch();
      },
    }),
  );

  // Guest trips are moved to the account on login (useClaimGuestTrips); only an explicit
  // "Sauvegarder" made before logging in also finalizes the trip.
  useEffect(() => {
    if (!pendingSave || !session?.user || !query.data?.trip) return;
    navigate({ to: '/trip/$tripId', params: { tripId }, search: {}, replace: true });
    if (query.data.trip.status !== 'finalized') saveToProfile({ tripId });
  }, [pendingSave, session?.user, query.data?.trip, tripId, navigate, saveToProfile]);

  const trip = query.data?.trip;
  const isLoggedIn = Boolean(session?.user);
  // `trip.isOwner` is computed by the API from the session and this browser's guest id.
  const isOwner = Boolean(session?.user && trip?.isOwner);
  // A trip created before signing in belongs to this browser's guest id: it can still go back to its form.
  const canEditConfiguration = Boolean(trip?.isOwner);

  const saveTrip = () => {
    track('trip_save_clicked', { is_logged_in: Boolean(session?.user) });
    if (!session?.user) {
      navigate({
        to: '/login',
        search: { redirect: `/trip/${tripId}?save=true` },
      });
      return;
    }
    saveToProfile({ tripId });
  };

  const quickMove = (fromDayId: string, activityId: string, targetDayId: string) => {
    const itinerary = toDraft(splitTripDays(query.data?.days ?? []).itineraryDays);
    quickMoveMutation.mutate({
      tripId,
      days: moveToDay(itinerary, fromDayId, activityId, targetDayId).map((d) => ({
        dayId: d.id,
        activityIds: d.activities.map((a) => a.id),
      })),
    });
  };

  const startEditing = () => {
    quickMoveMutation.reset();
    updatePlanningMutation.reset();
    setDraft(toDraft(splitTripDays(query.data?.days ?? []).itineraryDays));
  };

  const saveDraft = () => {
    if (!draft) return;
    updatePlanningMutation.mutate({
      tripId,
      days: draft.map((d) => ({ dayId: d.id, activityIds: d.activities.map((a) => a.id) })),
    });
  };

  /** Edit callbacks for one day of the draft. */
  const editDay = (dayId: string) => ({
    onMove: (activityId: string, offset: -1 | 1) =>
      setDraft((d) => d && moveWithinDay(d, dayId, activityId, offset)),
    onMoveToDay: (activityId: string, targetDayId: string) =>
      setDraft((d) => d && moveToDay(d, dayId, activityId, targetDayId)),
    onRemove: (activityId: string) => setDraft((d) => d && removeFromDay(d, dayId, activityId)),
  });

  return {
    query,
    isLoggedIn,
    isOwner,
    canEditConfiguration,
    save: {
      run: saveTrip,
      isPending: isSavingTrip,
      showBanner: showSavedBanner,
      closeBanner: () => setShowSavedBanner(false),
    },
    rename: {
      isPending: renameMutation.isPending,
      run: (title: string) => renameMutation.mutateAsync({ tripId, title }),
    },
    generate: {
      run: () => generateMutation.mutate({ tripId }),
      isPending: generateMutation.isPending,
      errorMessage: generateMutation.isError
        ? ((generateMutation.error as { message?: string })?.message ??
          'Erreur lors de la génération.')
        : null,
    },
    replace: {
      target: placeTarget,
      open: (place: Activity) => setPlaceTarget({ kind: 'replace', place }),
      openAdd: (day: Day) => setPlaceTarget({ kind: 'add', day }),
      close: closeReplace,
      onReplaced: handleReplaced,
    },
    quickMove: {
      run: quickMove,
      isPending: quickMoveMutation.isPending,
      errorMessage: quickMoveMutation.isError
        ? quickMoveMutation.error.message || 'Impossible de déplacer ce lieu.'
        : null,
    },
    edit: {
      draft,
      start: startEditing,
      cancel: () => setDraft(null),
      save: saveDraft,
      editDay,
      isPending: updatePlanningMutation.isPending,
      errorMessage: updatePlanningMutation.isError
        ? updatePlanningMutation.error.message || "Impossible d'enregistrer le planning."
        : null,
    },
  };
}
