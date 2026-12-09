import type { RouterInputs } from '@/lib/trpc';

/** The constraints asked before the swipe, as `discovery.start` expects them. All optional. */
export type Constraints = RouterInputs['discovery']['start']['constraints'];
export type Departure = NonNullable<Constraints['departure']>;

/** Longest stay, as in the trip form. */
export const MAX_STAY_DAYS = 14;
export const MIN_BUDGET_EUR = 50;
export const MAX_BUDGET_EUR = 50_000;

/** What the user typed, as in the fields: turned into constraints when the session starts. */
export interface ConstraintsForm {
  /** ISO dates (`YYYY-MM-DD`), empty when not given. */
  startDate: string;
  endDate: string;
  durationDays: string;
  /** Euros per person for the stay, travel excluded. */
  budgetEur: string;
  departure: Departure | null;
  /** Picked instead of letting the swipe find the destination: only this country is swiped. */
  country: string | null;
  /** A city of that country: the destination is set, the swipe picks its places. */
  cityId: number | null;
}

export const EMPTY_FORM: ConstraintsForm = {
  startDate: '',
  endDate: '',
  durationDays: '',
  budgetEur: '',
  departure: null,
  country: null,
  cityId: null,
};

export type ConstraintsErrors = Partial<Record<'endDate' | 'durationDays' | 'budgetEur', string>>;

export interface ChoiceOption<T> {
  value: T;
  label: string;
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

/** The length shown in its field: counted from the dates once both are picked. */
export function shownDuration(form: ConstraintsForm): string {
  return form.startDate && form.endDate
    ? String(stayDays(form.startDate, form.endDate))
    : form.durationDays;
}

/** A new departure date; the return date is cleared when it no longer fits after it. */
export function withStartDate(form: ConstraintsForm, startDate: string): ConstraintsForm {
  const { endDate } = form;
  const fits = !endDate || (endDate >= startDate && stayDays(startDate, endDate) <= MAX_STAY_DAYS);
  return { ...form, startDate, endDate: fits ? endDate : '' };
}

/** A whole number typed in a field (spaces allowed, "1 500"), or null when it is not one. */
function parseWholeNumber(text: string): number | null {
  const digits = text.replace(/\s/g, '');
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

/** The constraints to send, or what is wrong with the answers. Empty fields are fine. */
export function toConstraints(form: ConstraintsForm): {
  constraints: Constraints;
  errors: ConstraintsErrors;
} {
  const errors: ConstraintsErrors = {};
  const { startDate, endDate } = form;

  if (endDate && !startDate) errors.endDate = 'Indique aussi ta date de départ.';
  else if (startDate && endDate && endDate < startDate) {
    errors.endDate = 'Le retour doit être après le départ.';
  } else if (startDate && endDate && stayDays(startDate, endDate) > MAX_STAY_DAYS) {
    errors.endDate = `Un séjour dure ${MAX_STAY_DAYS} jours au plus.`;
  }

  let durationDays: number | null = null;
  if (startDate && endDate) {
    if (!errors.endDate) durationDays = stayDays(startDate, endDate);
  } else if (form.durationDays.trim()) {
    durationDays = parseWholeNumber(form.durationDays);
    if (durationDays === null || durationDays < 1 || durationDays > MAX_STAY_DAYS) {
      errors.durationDays = `Entre 1 et ${MAX_STAY_DAYS} jours.`;
      durationDays = null;
    }
  }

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
      departure: form.departure,
      country: form.country,
      cityId: form.country ? form.cityId : null,
    },
    errors,
  };
}

/** The countries and their cities that can be picked, as `discovery.destinations` returns them. */
export type PickableDestinations = { country: string; cities: { id: number; name: string }[] }[];

/** A new country: the city picked belonged to the previous one. */
export function withCountry(form: ConstraintsForm, country: string | null): ConstraintsForm {
  return { ...form, country, cityId: null };
}

export const DEPARTURE_OPTIONS: ChoiceOption<Departure>[] = [
  { value: 'paris', label: 'Paris' },
  { value: 'lyon', label: 'Lyon' },
  { value: 'marseille', label: 'Marseille' },
  { value: 'toulouse', label: 'Toulouse' },
  { value: 'bordeaux', label: 'Bordeaux' },
  { value: 'lille', label: 'Lille' },
  { value: 'nantes', label: 'Nantes' },
  { value: 'nice', label: 'Nice' },
  { value: 'strasbourg', label: 'Strasbourg' },
  { value: 'rennes', label: 'Rennes' },
];
