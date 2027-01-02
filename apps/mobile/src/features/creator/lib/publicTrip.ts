import { pluralize } from '@/domain/date';
import type { RouterOutputs } from '@/lib/trpc';

import { FEATURE_OPTIONS, TRANSPORT_OPTIONS } from './tripInfos';

export type PublicTrip = RouterOutputs['creators']['trip'];
export type PublicDay = PublicTrip['days'][number];
export type OfferedStop = Extract<PublicDay, { isFree: true }>['stops'][number];
export type TripCardData = RouterOutputs['creators']['feed']['trips'][number];

/** 18 460 → « 18,4 k »: rounded down, never more than the real count. */
export function formatCount(count: number) {
  if (count < 1000) return String(count);
  const [value, unit] =
    count < 1_000_000
      ? [Math.floor(count / 100) / 10, 'k']
      : [Math.floor(count / 100_000) / 10, 'M'];
  return `${String(value).replace('.', ',')} ${unit}`;
}

export const formatEuros = (cents: number) => `${Math.round(cents / 100)} €`;

/** « 7 jours · 6 nuits » */
export const durationLabel = (days: number) =>
  days > 1 ? `${pluralize(days, 'jour')} · ${pluralize(days - 1, 'nuit')}` : '1 jour';

export const offeredLabel = (freeDays: number) =>
  freeDays ? pluralize(freeDays, 'jour offert', 'jours offerts') : 'Aucun jour offert';

const labelsOf = (options: { id: string; label: string }[], picked: string[]) =>
  options.filter(({ id }) => picked.includes(id)).map(({ label }) => label);

/** « Train, ferry et à pied » */
export function transportsLabel(transports: string[]) {
  const names = labelsOf(TRANSPORT_OPTIONS, transports).join(', ').toLowerCase();
  const sentence = names.replace(/, ([^,]*)$/, ' et $1');
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

export const featureLabels = (features: string[]) => labelsOf(FEATURE_OPTIONS, features);

/** Titles of the days, one after the other: two days in a row in one city count once. */
export const routeStops = (days: Pick<PublicDay, 'title'>[]) =>
  days
    .flatMap(({ title }) => title ?? [])
    .filter((title, index, titles) => title !== titles[index - 1]);

/** What the locked days hold, without telling anything about them. */
export const unlockItems = (stopCount: number) => [
  stopCount > 1 ? `Les ${stopCount} étapes, jour par jour` : 'Tout l’itinéraire, jour par jour',
  'Ses adresses testées',
  'Ses conseils et ses liens utiles',
];
