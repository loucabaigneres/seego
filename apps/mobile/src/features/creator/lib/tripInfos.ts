import type { RouterInputs, RouterOutputs } from '@/lib/trpc';

type Trip = RouterOutputs['creatorTrip']['get'];
export type TripInfosInput = NonNullable<RouterInputs['creatorTrip']['saveDraft']['infos']>;
type Transport = TripInfosInput['transports'][number];
type Feature = TripInfosInput['features'][number];

export type TripInfosForm = {
  title: string;
  /** Picked together from the destination search, never typed. */
  country: string;
  region: string;
  durationDays: number;
  /** Whole euros, digits only. */
  budget: string;
  bestPeriod: string;
  transports: Transport[];
  features: Feature[];
  featuresNote: string;
  shortDescription: string;
};

export type TripInfosErrors = Partial<Record<keyof TripInfosForm, string>>;

// Same bounds as the API (`apps/api/src/trpc/schemas/creatorTrip.ts`).
export const MAX_LENGTH = {
  title: 120,
  budget: 5,
  bestPeriod: 60,
  featuresNote: 200,
  shortDescription: 200,
} as const;
export const DURATION_RANGE = { min: 1, max: 30 };

export const TRANSPORT_OPTIONS: { id: Transport; label: string }[] = [
  { id: 'train', label: 'Train' },
  { id: 'ferry', label: 'Ferry' },
  { id: 'bus', label: 'Bus' },
  { id: 'car', label: 'Voiture' },
  { id: 'bike', label: 'Vélo' },
  { id: 'walk', label: 'À pied' },
];

export const FEATURE_OPTIONS: { id: Feature; label: string }[] = [
  { id: 'vegetarian', label: 'Végétarien' },
  { id: 'vegan', label: 'Végan' },
  { id: 'halal', label: 'Halal' },
  { id: 'kosher', label: 'Casher' },
  { id: 'gluten_free', label: 'Sans gluten' },
  { id: 'alcohol_free', label: 'Sans alcool' },
  { id: 'with_children', label: 'Avec enfants' },
  { id: 'reduced_mobility', label: 'Accessible PMR' },
];

/** Picked options in the order they are shown, so picking one back is not a change. */
const pick = <T extends string>(options: { id: T }[], picked: readonly string[]) =>
  options.map(({ id }) => id).filter((id) => picked.includes(id));

export const toggleTransport = (picked: Transport[], id: Transport) =>
  pick(TRANSPORT_OPTIONS, toggled(picked, id));
export const toggleFeature = (picked: Feature[], id: Feature) =>
  pick(FEATURE_OPTIONS, toggled(picked, id));

const toggled = (picked: string[], id: string) =>
  picked.includes(id) ? picked.filter((other) => other !== id) : [...picked, id];

export const digitsOnly = (text: string) => text.replace(/\D/g, '');

/** « Campanie » in « Italie », or a whole country: no region then. */
export function toDestination({ name, country }: { name: string; country: string | null }) {
  return { country: country ?? name, region: name === country ? '' : name };
}

/** « Italie · Campanie » */
export const destinationLabel = (country: string, region: string) =>
  [country, region].filter(Boolean).join(' · ');

export function toForm(
  trip: Omit<Trip, 'id' | 'status' | 'draftStep' | 'days' | 'media'>,
): TripInfosForm {
  return {
    title: trip.title ?? '',
    country: trip.country ?? '',
    region: trip.region ?? '',
    durationDays: trip.durationDays,
    budget:
      trip.budgetPerPersonCents === null ? '' : String(Math.round(trip.budgetPerPersonCents / 100)),
    bestPeriod: trip.bestPeriod ?? '',
    transports: pick(TRANSPORT_OPTIONS, trip.transports),
    features: pick(FEATURE_OPTIONS, trip.features),
    featuresNote: trip.featuresNote ?? '',
    shortDescription: trip.shortDescription ?? '',
  };
}

const textOrNull = (text: string) => text.trim() || null;

/** What a draft saves, complete or not. */
export function toInput(form: TripInfosForm): TripInfosInput {
  return {
    title: textOrNull(form.title),
    country: textOrNull(form.country),
    region: textOrNull(form.region),
    durationDays: form.durationDays,
    budgetPerPersonCents: form.budget ? Number(form.budget) * 100 : null,
    bestPeriod: textOrNull(form.bestPeriod),
    transports: form.transports,
    features: form.features,
    featuresNote: textOrNull(form.featuresNote),
    shortDescription: textOrNull(form.shortDescription),
  };
}

/** Whether leaving would lose something: stray spaces are not worth a question. */
export function isDirty(form: TripInfosForm, saved: TripInfosForm) {
  return JSON.stringify(toInput(form)) !== JSON.stringify(toInput(saved));
}

/** What « Continuer » asks for; empty when the step is complete. */
export function validateInfos(form: TripInfosForm): TripInfosErrors {
  const errors: TripInfosErrors = {};
  if (!form.title.trim()) errors.title = 'Donne un titre à ton voyage.';
  if (!form.country.trim()) errors.country = 'Choisis ta destination dans la liste.';
  if (!form.shortDescription.trim())
    errors.shortDescription = 'Décris ton voyage en quelques mots.';
  return errors;
}
