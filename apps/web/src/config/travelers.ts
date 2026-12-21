/**
 * Who travels and how: asked before the swipe and again in the trip form. The ids are stored
 * on the trip (`dietaryRestrictions`, `medicalConditions`, `intensity`), the same as on mobile.
 */

export type Intensity = 'chill' | 'balanced' | 'intense';

export const INTENSITY_OPTIONS: readonly { id: Intensity; title: string; description: string }[] = [
  { id: 'chill', title: 'Relax', description: 'Prendre son temps' },
  { id: 'balanced', title: 'Équilibré', description: 'Un peu de tout' },
  { id: 'intense', title: 'Intense', description: 'Explorer un max' },
];

export const DIETARY_OPTIONS = [
  { id: 'vegetarian', label: 'Végétarien' },
  { id: 'vegan', label: 'Végan' },
  { id: 'gluten_free', label: 'Sans gluten' },
  { id: 'halal', label: 'Halal' },
  { id: 'kosher', label: 'Casher' },
] as const;

export const MEDICAL_OPTIONS = [
  { id: 'reduced_mobility', label: 'Mobilité réduite' },
  { id: 'pregnancy', label: 'Grossesse' },
  { id: 'asthma', label: 'Asthme / Problèmes respiratoires' },
  { id: 'vertigo', label: 'Vertige sévère' },
] as const;

/** Most travelers a trip can have (same cap as the API and the mobile app). */
export const MAX_TRAVELERS = 20;

/** Longest trip, so longest stay asked before the swipe (same cap as the API and the mobile app). */
export const MAX_TRIP_DAYS = 30;
/** Age given to a traveler added to the count, until it is changed. */
export const DEFAULT_AGE = 25;

/** Highest age accepted, as the API (`MAX_TRAVELER_AGE`) and the mobile app. */
export const MAX_TRAVELER_AGE = 130;
export const AGE_TOO_HIGH =
  'Même Jeanne Calment, la doyenne de l’humanité, s’est arrêtée à 122 ans.';

/** "id, id, free text": how the trip stores the options picked and what was typed. */
export function joinOptions(options: readonly string[], custom: string | undefined): string {
  return [...options, custom?.trim()].filter(Boolean).join(', ');
}
