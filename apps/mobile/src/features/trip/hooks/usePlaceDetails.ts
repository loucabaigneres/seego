import { useState } from 'react';

import { WAITS_FOR_DISMISS, type PlaceRef } from './usePlaceActions';
import type { TripActivity, TripDay } from './useTrip';

/**
 * A tap on a planned place: its detail sheet. "Modifier" there closes it, then hands the place
 * to `onEdit` (the "Modifier" sheet), once the modal is gone on iOS.
 */
export function usePlaceDetails(onEdit: (ref: PlaceRef) => void) {
  const [place, setPlace] = useState<PlaceRef | null>(null);
  /** "Modifier" was pressed: waits for the sheet to close (iOS). */
  const [editing, setEditing] = useState<PlaceRef | null>(null);

  return {
    place,
    open: (day: TripDay, activity: TripActivity, step: number) => setPlace({ day, activity, step }),
    close: () => setPlace(null),
    edit: () => {
      if (!place) return;
      setPlace(null);
      if (WAITS_FOR_DISMISS) setEditing(place);
      else onEdit(place);
    },
    /** The modal of the sheet is gone (iOS): "Modifier" can open its own sheet. */
    dismissed: () => {
      if (!editing) return;
      setEditing(null);
      onEdit(editing);
    },
  };
}

export type PlaceDetailsState = ReturnType<typeof usePlaceDetails>;
