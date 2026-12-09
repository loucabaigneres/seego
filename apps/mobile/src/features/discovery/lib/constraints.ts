import type { RouterInputs } from '@/lib/trpc';

/** The constraints asked before the swipe, as `discovery.start` expects them. All optional. */
export type Constraints = RouterInputs['discovery']['start']['constraints'];
export type Departure = NonNullable<Constraints['departure']>;

export const NO_CONSTRAINTS: Constraints = {
  month: null,
  durationDays: null,
  budgetEur: null,
  departure: null,
};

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

/** The next 12 months, from the current one. The year is shown once it changes. */
export function upcomingMonths(today: Date): ChoiceOption<number>[] {
  const year = today.getFullYear();
  return Array.from({ length: 12 }, (_, offset) => {
    const date = new Date(year, today.getMonth() + offset, 1);
    const name = monthName(date.getMonth() + 1);
    const label = date.getFullYear() === year ? name : `${name} ${date.getFullYear()}`;
    return { value: date.getMonth() + 1, label: label.charAt(0).toUpperCase() + label.slice(1) };
  });
}

export const DURATION_OPTIONS: ChoiceOption<number>[] = [
  { value: 2, label: 'Un week-end' },
  { value: 4, label: '3 à 5 jours' },
  { value: 7, label: 'Une semaine' },
  { value: 12, label: 'Plus long' },
];

/** Budget per person for the stay, travel excluded. */
export const BUDGET_OPTIONS: ChoiceOption<number>[] = [
  { value: 300, label: 'Jusqu’à 300 €' },
  { value: 600, label: 'Jusqu’à 600 €' },
  { value: 1000, label: 'Jusqu’à 1 000 €' },
  { value: 1500, label: 'Jusqu’à 1 500 €' },
  { value: 2500, label: 'Jusqu’à 2 500 €' },
];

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

/** Selects an option, or clears it when it was already selected. */
export function toggleConstraint<K extends keyof Constraints>(
  constraints: Constraints,
  key: K,
  value: NonNullable<Constraints[K]>,
): Constraints {
  return { ...constraints, [key]: constraints[key] === value ? null : value };
}
