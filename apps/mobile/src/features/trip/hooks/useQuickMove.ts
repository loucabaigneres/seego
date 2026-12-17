import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { track } from '@/lib/analytics';
import { trpc } from '@/lib/trpc';

import { moveToDay, toDraft, toPlanningInput } from '../lib/planning-edits';
import type { TripActivity, TripDay } from './useTrip';

/**
 * "Déplacer" on a place outside edit mode: sends it to the end of another day and saves at once,
 * through the same `discovery.updatePlanning` as the edit mode.
 */
export function useQuickMove(tripId: string, itinerary: TripDay[]) {
  const queryClient = useQueryClient();
  const [moving, setMoving] = useState<{ day: TripDay; activity: TripActivity } | null>(null);

  const mutation = useMutation(
    trpc.discovery.updatePlanning.mutationOptions({
      onSuccess: () => {
        track('activity_moved');
        queryClient.invalidateQueries({ queryKey: trpc.user.getTrips.queryKey() });
        return queryClient.invalidateQueries({
          queryKey: trpc.discovery.getTrip.queryKey({ tripId }),
        });
      },
    }),
  );

  return {
    open: (day: TripDay, activity: TripActivity) => {
      mutation.reset();
      setMoving({ day, activity });
    },
    /** Days the place can go to; `null` while no move is open. */
    targets: moving ? itinerary.filter((day) => day.id !== moving.day.id) : null,
    /** "Da Enzo al 29 · actuellement au jour 1", under the sheet's title. */
    label: moving
      ? `${moving.activity.title} · actuellement au jour ${moving.day.dayIndex}`
      : undefined,
    close: () => setMoving(null),
    moveTo: (targetDayId: string) => {
      if (!moving) return;
      mutation.mutate(
        toPlanningInput(
          tripId,
          moveToDay(toDraft(itinerary), moving.day.id, moving.activity.id, targetDayId),
        ),
      );
      setMoving(null);
    },
    errorMessage: mutation.isError
      ? mutation.error.message || 'Impossible de déplacer ce lieu.'
      : null,
  };
}
