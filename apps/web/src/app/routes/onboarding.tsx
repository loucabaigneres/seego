import { createFileRoute, redirect } from '@tanstack/react-router';
import { z } from 'zod';

const onboardingSearchSchema = z.object({
  /** Group trip the quiz fills instead of creating a trip. */
  tripId: z.string().optional(),
});

/**
 * Former entry of "Créer mon voyage": the quiz now comes after "Avant de swiper", on
 * `/discovery`, and only when no country is picked. Kept so older links still land there.
 */
export const Route = createFileRoute('/onboarding')({
  validateSearch: (search: Record<string, unknown>) => onboardingSearchSchema.parse(search),
  beforeLoad: ({ search }) => {
    throw redirect({ to: '/discovery', search: { tripId: search.tripId }, replace: true });
  },
});
