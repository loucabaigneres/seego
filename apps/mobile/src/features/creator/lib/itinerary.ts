import type { TripDay } from './stopForm';

/** Days 1 to `durationDays`: new ones are empty, the last ones go. */
export function resizeDays(days: TripDay[], durationDays: number): TripDay[] {
  return Array.from(
    { length: durationDays },
    (_, i) => days[i] ?? { dayNumber: i + 1, title: null, isFree: false, stops: [] },
  );
}

/** The stops of a day in the order of `ids`; the other days stay as they are. */
export function orderStops(days: TripDay[], dayNumber: number, ids: string[]): TripDay[] {
  return days.map((day) =>
    day.dayNumber === dayNumber
      ? { ...day, stops: ids.flatMap((id) => day.stops.find((stop) => stop.id === id) ?? []) }
      : day,
  );
}

/** « Jour 2 · Pompéi » */
export const dayLabel = ({ dayNumber, title }: Pick<TripDay, 'dayNumber' | 'title'>) =>
  [`Jour ${dayNumber}`, title].filter(Boolean).join(' · ');
