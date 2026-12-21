import { useState } from 'react';
import { Platform } from 'react-native';

import { canRelocate } from '../lib/planning-edits';
import type { TripActivity, TripDay } from './useTrip';

export type PlaceAction = 'replace' | 'move';

/** iOS can't present a modal while another one is closing: the next sheet waits for it. */
export const WAITS_FOR_DISMISS = Platform.OS === 'ios';

export interface PlaceRef {
  day: TripDay;
  activity: TripActivity;
  /** Its number in the day, as in the timeline. */
  step: number;
}

/**
 * "Modifier" on a planned place: a small sheet to replace it or move it to another day, which
 * then opens the matching sheet. A place that can only be replaced (the hotel, a one-day trip)
 * goes straight to the replacement.
 */
export function usePlaceActions(
  itinerary: TripDay[],
  run: { replace: (ref: PlaceRef) => void; move: (ref: PlaceRef) => void },
) {
  const [place, setPlace] = useState<PlaceRef | null>(null);
  /** The action picked, waiting for the sheet to close (iOS). */
  const [pending, setPending] = useState<{ action: PlaceAction; ref: PlaceRef } | null>(null);

  const canMove = (activity: TripActivity) => canRelocate(activity) && itinerary.length > 1;

  return {
    place: place?.activity ?? null,
    open: (day: TripDay, activity: TripActivity, step: number) => {
      const ref = { day, activity, step };
      if (canMove(activity)) setPlace(ref);
      else run.replace(ref);
    },
    close: () => setPlace(null),
    pick: (action: PlaceAction) => {
      if (!place) return;
      setPlace(null);
      if (WAITS_FOR_DISMISS) setPending({ action, ref: place });
      else run[action](place);
    },
    /** The sheet's modal is gone (iOS): the picked action can open its own sheet. */
    dismissed: () => {
      if (!pending) return;
      setPending(null);
      run[pending.action](pending.ref);
    },
  };
}

export type PlaceActions = ReturnType<typeof usePlaceActions>;
