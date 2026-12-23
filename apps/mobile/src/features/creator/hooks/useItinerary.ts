import { useMutation, useQueryClient } from '@tanstack/react-query';

import { trpc } from '@/lib/trpc';

import { saveErrorMessage } from '../lib/errors';
import { orderStops } from '../lib/itinerary';

/** Writes on the days of a draft: their title and the order of their stops. */
export function useItinerary(tripId: string) {
  const queryClient = useQueryClient();
  const { queryKey } = trpc.creatorTrip.get.queryOptions({ tripId });
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  // On error the refresh puts the saved order back.
  const reorder = useMutation(
    trpc.creatorTrip.itinerary.reorderStops.mutationOptions({ onSettled: refresh }),
  );
  const title = useMutation(
    trpc.creatorTrip.itinerary.saveDay.mutationOptions({ onSuccess: refresh }),
  );

  return {
    /** Shows the new order at once (the list already moved), then saves it. */
    setOrder: (dayNumber: number, stopIds: string[]) => {
      const day = queryClient.getQueryData(queryKey)?.days[dayNumber - 1];
      if (!day || day.stops.map((stop) => stop.id).join() === stopIds.join()) return;
      queryClient.setQueryData(queryKey, (old) =>
        old ? { ...old, days: orderStops(old.days, dayNumber, stopIds) } : old,
      );
      reorder.mutate({ tripId, dayNumber, stopIds });
    },
    orderError: reorder.error
      ? saveErrorMessage(reorder.error, 'Impossible d’enregistrer ce nouvel ordre.')
      : null,
    saveTitle: (dayNumber: number, text: string, onSaved: () => void) =>
      title.mutate({ tripId, dayNumber, title: text.trim() || null }, { onSuccess: onSaved }),
    isSavingTitle: title.isPending,
    titleError: title.error
      ? saveErrorMessage(title.error, 'Impossible d’enregistrer ce titre.')
      : null,
    resetTitle: title.reset,
  };
}

export type Itinerary = ReturnType<typeof useItinerary>;
