import {
  AGE_TOO_HIGH,
  DEFAULT_AGE,
  type Intensity,
  joinOptions,
  MAX_TRAVELER_AGE,
  MAX_TRAVELERS,
  MAX_TRIP_DAYS,
} from '@/config/travelers';
import type { RouterInputs, RouterOutputs } from '@/lib/trpc';

/** The constraints asked before the swipe, as `discovery.start` expects them. */
export type Constraints = RouterInputs['discovery']['start']['constraints'];
/** Who travels and how, saved on the trip the itinerary is built from. */
export type Travelers = NonNullable<RouterInputs['discovery']['start']['travelers']>;

export const MIN_BUDGET_EUR = 50;
export const MAX_BUDGET_EUR = 50_000;

/** What the user typed, as in the fields: turned into constraints when the session starts. */
export interface ConstraintsForm {
  /** ISO dates (`YYYY-MM-DD`), empty until picked. Both are required. */
  startDate: string;
  endDate: string;
  /** Euros per person for the stay, travel excluded. */
  budgetEur: string;
  /** Picked instead of letting the swipe find the destination: only this country is swiped. */
  country: string | null;
  /** A city of that country: the destination is set, the swipe picks its places. */
  cityId: number | null;
  numberOfPeople: number;
  /** One per traveler, as typed. */
  ages: string[];
  intensity: Intensity;
  /** Option ids picked, and what was typed next to them. Only asked to signed-in users. */
  dietary: string[];
  dietaryCustom: string;
  medical: string[];
  medicalCustom: string;
}

export const EMPTY_FORM: ConstraintsForm = {
  startDate: '',
  endDate: '',
  budgetEur: '',
  country: null,
  cityId: null,
  numberOfPeople: 1,
  ages: [String(DEFAULT_AGE)],
  intensity: 'balanced',
  dietary: [],
  dietaryCustom: '',
  medical: [],
  medicalCustom: '',
};

export type ConstraintsErrors = Partial<
  Record<'startDate' | 'endDate' | 'budgetEur' | 'ages', string>
>;

/**
 * The form's steps: where and when, who travels, then health and diet. Guests skip the last one
 * (GDPR art. 9: no account, no consent to collect them).
 */
export type FormStep = 'trip' | 'travelers' | 'details';

export function formSteps(isSignedIn: boolean): FormStep[] {
  return isSignedIn ? ['trip', 'travelers', 'details'] : ['trip', 'travelers'];
}

const MONTH_NAMES = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** French name of a month (1 to 12). */
export function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? '';
}

const DAY_MS = 86_400_000;

/** The ISO date `days` days after `iso`. */
export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Days of a stay from its first to its last day, both included. */
export function stayDays(startDate: string, endDate: string): number {
  return Math.round((Date.parse(endDate) - Date.parse(startDate)) / DAY_MS) + 1;
}

/** A new departure date; the return date is cleared when it no longer fits after it. */
export function withStartDate(form: ConstraintsForm, startDate: string): ConstraintsForm {
  const { endDate } = form;
  const fits = !endDate || (endDate >= startDate && stayDays(startDate, endDate) <= MAX_TRIP_DAYS);
  return { ...form, startDate, endDate: fits ? endDate : '' };
}

/** A whole number typed in a field (spaces allowed, "1 500"), or null when it is not one. */
function parseWholeNumber(text: string): number | null {
  const digits = text.replace(/\s/g, '');
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

/**
 * The constraints to send, or what is wrong with the answers. The dates are required (the
 * itinerary is built on them); the country, the city and the budget are not.
 */
export function toConstraints(form: ConstraintsForm): {
  constraints: Constraints;
  errors: ConstraintsErrors;
} {
  const errors: ConstraintsErrors = {};
  const { startDate, endDate } = form;

  if (!startDate) errors.startDate = 'Choisis ta date de départ.';
  if (!endDate) errors.endDate = 'Choisis ta date de retour.';
  else if (startDate && endDate < startDate) {
    errors.endDate = 'Le retour doit être après le départ.';
  } else if (startDate && stayDays(startDate, endDate) > MAX_TRIP_DAYS) {
    errors.endDate = `Un séjour dure ${MAX_TRIP_DAYS} jours au plus.`;
  }

  const durationDays =
    startDate && endDate && !errors.endDate ? stayDays(startDate, endDate) : null;

  let budgetEur: number | null = null;
  if (form.budgetEur.trim()) {
    budgetEur = parseWholeNumber(form.budgetEur);
    if (budgetEur === null || budgetEur < MIN_BUDGET_EUR || budgetEur > MAX_BUDGET_EUR) {
      errors.budgetEur = `Indique un montant entre ${MIN_BUDGET_EUR} et 50 000 €.`;
      budgetEur = null;
    }
  }

  return {
    constraints: {
      startDate: startDate || null,
      endDate: endDate || null,
      durationDays,
      budgetEur,
      // Not asked any more: the travel-time filter of the model stays off.
      departure: null,
      country: form.country,
      cityId: form.country ? form.cityId : null,
    },
    errors,
  };
}

const AGE_ERROR = 'Indique l’âge de chaque voyageur.';

/**
 * Who travels and how, or what is wrong with the ages. Health and diet are only sent for
 * signed-in users: the API does not keep a guest's anyway.
 */
export function toTravelers(
  form: ConstraintsForm,
  isSignedIn: boolean,
): { travelers: Travelers; errors: ConstraintsErrors } {
  const ages = form.ages.map(parseWholeNumber);
  const errors: ConstraintsErrors = ages.some((age) => age === null)
    ? { ages: AGE_ERROR }
    : ages.some((age) => age! > MAX_TRAVELER_AGE)
      ? { ages: AGE_TOO_HIGH }
      : {};
  return {
    travelers: {
      numberOfPeople: form.numberOfPeople,
      ages: ages.map((age) => age ?? DEFAULT_AGE),
      intensity: form.intensity,
      dietaryRestrictions: isSignedIn ? joinOptions(form.dietary, form.dietaryCustom) : '',
      medicalConditions: isSignedIn ? joinOptions(form.medical, form.medicalCustom) : '',
    },
    errors,
  };
}

/** What is wrong with the answers of one step. */
export function stepErrors(form: ConstraintsForm, step: FormStep): ConstraintsErrors {
  if (step === 'trip') return toConstraints(form).errors;
  if (step === 'travelers') return toTravelers(form, false).errors;
  return {};
}

/** A new number of travelers: the ages typed are kept, the ones added start at 25. */
export function withTravelerCount(form: ConstraintsForm, count: number): ConstraintsForm {
  const numberOfPeople = Math.min(Math.max(count, 1), MAX_TRAVELERS);
  const ages = Array.from(
    { length: numberOfPeople },
    (_, index) => form.ages[index] ?? String(DEFAULT_AGE),
  );
  return { ...form, numberOfPeople, ages };
}

/** One traveler's age, as typed. */
export function withAge(form: ConstraintsForm, index: number, age: string): ConstraintsForm {
  return { ...form, ages: form.ages.map((current, i) => (i === index ? age : current)) };
}

/** Picks or unpicks a diet or health option. */
export function withToggled(
  form: ConstraintsForm,
  list: 'dietary' | 'medical',
  id: string,
): ConstraintsForm {
  const current = form[list];
  return {
    ...form,
    [list]: current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
  };
}

/** The countries and their cities that can be picked, as `discovery.destinations` returns them. */
export type PickableDestinations = RouterOutputs['discovery']['destinations'];

/** Same margin as the model's budget filter: a budget this close to the cost still fits. */
const BUDGET_TOLERANCE = 1.15;

/** A budget too low for the stay picked: what it would rather take. */
export interface BudgetAdvice {
  /** Euros per person for the stay, travel excluded, rounded up to 50 €. */
  recommendedEur: number;
  days: number;
  /** The city picked, or null for a whole country (its cheapest city then). */
  cityName: string | null;
}

/**
 * Warns when the budget does not cover the stay: it needs the budget, the length and a country
 * (or city) picked. For a country, its cheapest city sets the bar. The swipe still starts.
 */
export function budgetAdvice(
  form: ConstraintsForm,
  destinations: PickableDestinations,
): BudgetAdvice | null {
  const { budgetEur, durationDays } = toConstraints(form).constraints;
  if (budgetEur === null || durationDays === null || form.country === null) return null;
  const cities = destinations.find((entry) => entry.country === form.country)?.cities ?? [];
  const inScope = form.cityId === null ? cities : cities.filter((city) => city.id === form.cityId);
  const costs = inScope.flatMap((city) => (city.dailyCostEur === null ? [] : [city.dailyCostEur]));
  if (costs.length === 0) return null;
  const needed = Math.min(...costs) * durationDays;
  if (budgetEur * BUDGET_TOLERANCE >= needed) return null;
  return {
    recommendedEur: Math.ceil(needed / 50) * 50,
    days: durationDays,
    cityName: form.cityId === null ? null : (inScope[0]?.name ?? null),
  };
}

/** "Budget déconseillé pour 14 jours à Venise. Le budget recommandé est plutôt de 2 400 €…" */
export function budgetAdviceMessage({ recommendedEur, days, cityName }: BudgetAdvice): string {
  const stay = `${days} jour${days > 1 ? 's' : ''} ${cityName ? `à ${cityName}` : 'dans ce pays'}`;
  return `Budget déconseillé pour ${stay}. Le budget recommandé est plutôt de ${recommendedEur.toLocaleString('fr-FR')} € par personne, hors transport.`;
}

/** A new country: the city picked belonged to the previous one. */
export function withCountry(form: ConstraintsForm, country: string | null): ConstraintsForm {
  return { ...form, country, cityId: null };
}
