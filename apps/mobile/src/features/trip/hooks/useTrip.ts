import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { splitTripDays, tripCoverImage } from '@/domain/trip';
import { track } from '@/lib/analytics';
import { trpc, type RouterOutputs } from '@/lib/trpc';

import { useDaySelection } from './useDaySelection';
import { useItineraryView } from './useItineraryView';
import { usePlanningDraft } from './usePlanningDraft';
import { usePlaceActions } from './usePlaceActions';
import { usePlaceDetails } from './usePlaceDetails';
import { useQuickMove } from './useQuickMove';
import { useReplacePlace } from './useReplacePlace';
import { useTripPdf } from './useTripPdf';
import { useTripRename } from './useTripRename';
import { useTripSave } from './useTripSave';

export type TripDay = RouterOutputs['discovery']['getTrip']['days'][number];
export type TripActivity = TripDay['activities'][number];
export type Trip = RouterOutputs['discovery']['getTrip']['trip'];

/**
 * A trip and its days, the day on screen, the generation of its itinerary when it has none yet,
 * and its manual edits (planning draft, replacing, adding or moving a place).
 */
export function useTrip(tripId: string) {
  const queryClient = useQueryClient();
  const query = useQuery(trpc.discovery.getTrip.queryOptions({ tripId }));

  const generation = useMutation(
    trpc.discovery.generateItinerary.mutationOptions({
      onSuccess: () => {
        track('itinerary_generated', { source: 'trip_page' });
        queryClient.invalidateQueries({ queryKey: trpc.discovery.getTrip.queryKey({ tripId }) });
        queryClient.invalidateQueries({ queryKey: trpc.user.getTrips.queryKey() });
      },
    }),
  );

  const days = splitTripDays(query.data?.days ?? []);
  const edit = usePlanningDraft(tripId, days.itinerary);
  const replace = useReplacePlace(tripId);
  const quickMove = useQuickMove(tripId, days.itinerary);
  const placeActions = usePlaceActions(days.itinerary, {
    replace: ({ activity, step }) => replace.open(activity, step),
    move: ({ day, activity }) => quickMove.open(day, activity),
  });
  const placeDetails = usePlaceDetails(({ day, activity, step }) =>
    placeActions.open(day, activity, step),
  );
  // While editing, the picker and the timeline show the draft.
  const selection = useDaySelection(edit.draft ?? days.itinerary);
  const itineraryView = useItineraryView(selection.scrollToPicker);
  const trip = query.data?.trip ?? null;
  const save = useTripSave(tripId, trip);
  const rename = useTripRename(tripId, trip);
  const pdf = useTripPdf(
    trip && {
      trip,
      itinerary: days.itinerary,
      coverImage: tripCoverImage(days.itinerary, days.likedPlaces),
    },
  );
  const errorCode = query.error?.data?.code;

  return {
    isLoading: query.isPending,
    // BAD_REQUEST: a deep link whose id is not a uuid. Retrying would not help either way.
    notFound: errorCode === 'NOT_FOUND' || errorCode === 'BAD_REQUEST',
    loadFailed: query.isError,
    retry: () => query.refetch(),
    trip,
    days,
    pdf,
    save,
    rename,
    selection,
    itineraryView,
    edit: {
      ...edit,
      start: () => {
        itineraryView.setView('itinerary');
        edit.start();
      },
    },
    replace,
    quickMove,
    placeActions,
    placeDetails,
    isGenerated: query.data?.isGenerated ?? false,
    generate: {
      run: () => generation.mutate({ tripId }),
      isPending: generation.isPending,
      failed: generation.isError,
    },
  };
}
