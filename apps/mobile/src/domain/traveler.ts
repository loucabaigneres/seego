/**
 * Who travels and how: asked before the swipe and again in the trip form. The ids are stored
 * on the trip (`dietaryRestrictions`, `medicalConditions`, `intensity`), the same as on the web.
 */

export type Intensity = 'chill' | 'balanced' | 'intense';
export type ConstraintList = 'dietary' | 'medical';

export type ChoiceLevel = 1 | 2 | 3;

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  hint: string;
  /** Drawn as ●○○ / € up to ●●● / €€€. */
  level: ChoiceLevel;
}

export const INTENSITY_OPTIONS: ChoiceOption<Intensity>[] = [
  { value: 'chill', label: 'Relax', hint: 'Tu prends ton temps.', level: 1 },
  { value: 'balanced', label: 'Équilibré', hint: 'Un peu de tout, sans courir.', level: 2 },
  { value: 'intense', label: 'Intense', hint: 'Tu explores un max.', level: 3 },
];

export interface ConstraintGroup {
  title: string;
  /** Ids are the ones the web sends, so both clients store the same values. */
  options: { id: string; label: string }[];
  customLabel: string;
  customPlaceholder: string;
}

export const CONSTRAINT_GROUPS: Record<ConstraintList, ConstraintGroup> = {
  dietary: {
    title: 'Restrictions alimentaires',
    options: [
      { id: 'vegetarian', label: 'Végétarien' },
      { id: 'vegan', label: 'Végan' },
      { id: 'gluten_free', label: 'Sans gluten' },
      { id: 'halal', label: 'Halal' },
      { id: 'kosher', label: 'Casher' },
    ],
    customLabel: 'Autre chose à préciser ?',
    customPlaceholder: 'Ex. : allergie aux arachides',
  },
  medical: {
    title: 'Conditions médicales',
    options: [
      { id: 'reduced_mobility', label: 'Mobilité réduite' },
      { id: 'pregnancy', label: 'Grossesse' },
      { id: 'asthma', label: 'Asthme / problèmes respiratoires' },
      { id: 'vertigo', label: 'Vertige sévère' },
    ],
    customLabel: 'Un besoin spécifique ?',
    customPlaceholder: 'Ex. : problèmes de dos',
  },
};

/** Same bounds as the API and the web. */
export const TRAVELERS_RANGE = { min: 1, max: 20 };
/** Age given to a traveler added to the count, until it is changed. */
export const DEFAULT_AGE = 25;

/** Highest age accepted, as the API (`MAX_TRAVELER_AGE`) and the web. */
export const MAX_TRAVELER_AGE = 130;
export const AGE_TOO_HIGH =
  'Même Jeanne Calment, la doyenne de l’humanité, s’est arrêtée à 122 ans.';

/** "id, id, free text": how the trip stores the options picked and what was typed. */
export function joinOptions(options: readonly string[], custom: string | undefined): string {
  return [...options, custom?.trim()].filter(Boolean).join(', ');
}
