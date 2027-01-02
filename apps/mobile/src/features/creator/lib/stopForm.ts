import type { RouterInputs, RouterOutputs } from '@/lib/trpc';

import type { AddressSuggestion } from '../hooks/useAddressAutocomplete';
import type { StopLink } from './stopLinks';

export type TripDay = RouterOutputs['creatorTrip']['get']['days'][number];
export type TripStop = TripDay['stops'][number];
type StopInput = Omit<RouterInputs['creatorTrip']['itinerary']['saveStop'], 'tripId' | 'stopId'>;
export type StopType = StopInput['type'];
export type StopFeature = StopInput['features'][number];
export type StopLocation = NonNullable<StopInput['location']>;

export type StopForm = {
  dayNumber: number;
  type: StopType | null;
  name: string;
  /** Picked from the address search, never typed. */
  location: StopLocation | null;
  /** `HH:MM` */
  startTime: string | null;
  durationMin: number | null;
  /** Whole euros per person, digits only. */
  price: string;
  tip: string;
  features: StopFeature[];
  photoMediaId: string | null;
  links: StopLink[];
  /** Place of Seego's catalogue: its name and address are not the creator's to change. */
  isCatalogue: boolean;
};
export type StopErrors = Partial<Record<'type' | 'location' | 'name', string>>;

// Same bounds as the API.
export const STOP_MAX_LENGTH = { name: 200, tip: 1000, price: 5 } as const;

export const FEATURE_LABELS: Record<StopFeature, string> = {
  vegan: 'Végan',
  vegetarian: 'Végétarien',
  halal: 'Halal',
  kosher: 'Casher',
  gluten_free: 'Sans gluten',
  alcohol_free: 'Sans alcool',
  pets_allowed: 'Chiens acceptés',
  reduced_mobility: 'Accessible PMR',
  with_children: 'Avec enfants',
  vegan_breakfast: 'Petit-déj végan',
  parking: 'Parking',
  free: 'Gratuit',
};

/** Same lists as the API, in the order shown. */
const FEATURES: Record<StopType, StopFeature[]> = {
  restaurant: ['vegan', 'vegetarian', 'halal', 'kosher', 'gluten_free', 'alcohol_free'],
  hotel: ['pets_allowed', 'reduced_mobility', 'with_children', 'vegan_breakfast', 'parking'],
  activity: ['reduced_mobility', 'with_children', 'pets_allowed', 'free'],
  other: ['reduced_mobility', 'pets_allowed'],
};
export const featureOptions = (type: StopType) =>
  FEATURES[type].map((id) => ({ id, label: FEATURE_LABELS[id] }));

/** Those of the type, in the order shown: picking one back is not a change. */
const pickFeatures = (type: StopType | null, picked: readonly string[]) =>
  type ? FEATURES[type].filter((id) => picked.includes(id)) : [];

export const toggleStopFeature = (form: StopForm, id: StopFeature) =>
  pickFeatures(
    form.type,
    form.features.includes(id) ? form.features.filter((f) => f !== id) : [...form.features, id],
  );

/** Another type keeps the features both have. */
export const changeType = (form: StopForm, type: StopType): Partial<StopForm> => ({
  type,
  features: pickFeatures(type, form.features),
});

/** The place goes back to the creator once a link is gone: it may be the one that found it. */
export const removeLink = (form: StopForm, url: string): Partial<StopForm> => ({
  links: form.links.filter((link) => link.url !== url),
  isCatalogue: false,
});

/** The name found is only a suggestion: it never replaces one already typed. */
export const pickAddress = (form: StopForm, found: AddressSuggestion): Partial<StopForm> => ({
  location: {
    address: found.address || found.name,
    city: found.city,
    country: found.country,
    lat: found.lat,
    lng: found.lng,
  },
  name: form.name.trim() ? form.name : found.name,
});

export const emptyStop = (dayNumber: number): StopForm => ({
  dayNumber,
  type: null,
  name: '',
  location: null,
  startTime: null,
  durationMin: null,
  price: '',
  tip: '',
  features: [],
  photoMediaId: null,
  links: [],
  isCatalogue: false,
});

export function toStopForm(stop: TripStop): StopForm {
  const { address, city, country, lat, lng } = stop.location;
  return {
    dayNumber: stop.dayNumber,
    type: stop.type,
    name: stop.name,
    location: address && lat !== null && lng !== null ? { address, city, country, lat, lng } : null,
    startTime: stop.startTime,
    durationMin: stop.durationMin,
    price: stop.priceCents === null ? '' : String(Math.round(stop.priceCents / 100)),
    tip: stop.tip ?? '',
    features: pickFeatures(stop.type, stop.features),
    photoMediaId: stop.photoMediaId,
    links: stop.links,
    isCatalogue: stop.isCatalogue,
  };
}

/** What « Ajouter » asks for; empty when the stop is complete. */
export function validateStop(form: StopForm): StopErrors {
  const errors: StopErrors = {};
  if (!form.type) errors.type = 'Choisis le type d’étape.';
  if (form.isCatalogue) return errors;
  if (!form.location) errors.location = 'Choisis l’adresse dans la liste.';
  if (!form.name.trim()) errors.name = 'Donne le nom du lieu.';
  return errors;
}

/** Null while the stop is not complete (see `validateStop`). */
export function toStopInput(form: StopForm): StopInput | null {
  if (!form.type || Object.keys(validateStop(form)).length > 0) return null;
  return {
    dayNumber: form.dayNumber,
    type: form.type,
    name: form.name.trim(),
    location: form.location,
    startTime: form.startTime,
    durationMin: form.durationMin,
    priceCents: form.price ? Number(form.price) * 100 : null,
    tip: form.tip.trim() || null,
    features: form.features,
    photoMediaId: form.photoMediaId,
    links: form.links,
  };
}

export const isStopDirty = (form: StopForm, saved: StopForm) =>
  JSON.stringify(form) !== JSON.stringify(saved);

/** 90 → « 1 h 30 » */
export function formatStopDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`;
}

const DURATIONS = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480, 720];
const NO_DURATION = 0;

/** A stored duration out of the list keeps its line. */
export const durationOptions = (current: number | null) => [
  { value: NO_DURATION, label: 'Non précisée' },
  ...[...new Set(current ? [...DURATIONS, current] : DURATIONS)]
    .sort((a, b) => a - b)
    .map((value) => ({ value, label: formatStopDuration(value) })),
];
