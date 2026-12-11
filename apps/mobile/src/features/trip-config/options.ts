import type { ChoiceOption } from '@/domain/traveler';

import type { AveragePrice, TripConfigStep } from './lib/trip-config';

export {
  CONSTRAINT_GROUPS,
  INTENSITY_OPTIONS,
  type ChoiceLevel,
  type ChoiceOption,
} from '@/domain/traveler';

export const STEP_COPY: Record<TripConfigStep, { title: string; subtitle: string }> = {
  travelers: {
    title: 'Les bases du voyage',
    subtitle: 'Quand pars-tu, combien de temps, et avec qui ?',
  },
  style: {
    title: 'Le rythme et le budget',
    subtitle: 'On cale le programme sur ton allure et ton budget.',
  },
  constraints: {
    title: 'Les derniers détails',
    subtitle: 'Tout est facultatif : dis-nous seulement ce qui compte pour toi.',
  },
};

export const BUDGET_OPTIONS: ChoiceOption<AveragePrice>[] = [
  { value: 'budget', label: 'Petit', hint: 'Les bons plans avant tout.', level: 1 },
  { value: 'mid', label: 'Moyen', hint: 'Un budget raisonnable.', level: 2 },
  { value: 'premium', label: 'Premium', hint: 'Tu te fais plaisir.', level: 3 },
];
