import { useState } from 'react';

import {
  dayRoutes,
  filterPins,
  mergeRepeatedPlaces,
  pinCategories,
  regionFor,
  sideBySideShifts,
  tripPins,
} from '../lib/map-pins';
import type { TripActivity, TripDay } from './useTrip';

/** Pins of the days on screen, the category filter and the place opened from its pin. */
export function useTripMap(days: TripDay[]) {
  const [category, setCategory] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Several days at once: pins name their day, the hotel shows once and no route is drawn.
  const overview = days.length > 1;
  const pins = tripPins<TripActivity>(days).map((pin) => ({ ...pin, repeated: false }));
  const visiblePins = filterPins(overview ? mergeRepeatedPlaces(pins) : pins, category);

  return {
    hasPins: pins.length > 0,
    categories: pinCategories(pins),
    category,
    overview,
    visiblePins,
    shifts: sideBySideShifts(visiblePins),
    // A filtered day keeps its step numbers but loses its route: it would join unrelated places.
    routes: overview || category !== null ? [] : dayRoutes(visiblePins),
    // Derived, not stored: a pin hidden by a filter closes its card on its own.
    selectedPin: visiblePins.find((pin) => pin.id === selectedId) ?? null,
    region: regionFor(visiblePins.map((pin) => pin.coordinate)),
    toggleCategory: (value: string) => setCategory((current) => (current === value ? null : value)),
    select: (id: string) => setSelectedId((current) => (current === id ? null : id)),
    clearSelection: () => setSelectedId(null),
  };
}
