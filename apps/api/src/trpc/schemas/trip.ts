import { z } from 'zod';

/** Mirrored by the mobile app (`domain/trip.ts`), which can only import API types. */
export const TRIP_TITLE_MAX_LENGTH = 80;

export const tripTitleSchema = z
  .string()
  .trim()
  .min(1, 'Le titre ne peut pas être vide.')
  .max(
    TRIP_TITLE_MAX_LENGTH,
    `Le titre doit comporter au plus ${TRIP_TITLE_MAX_LENGTH} caractères.`,
  );

/**
 * Same bounds as the web and mobile forms (`MAX_TRIP_DAYS` there too, which can only import API
 * types). Also the bounds of the answers before the swipe (`schemas/discovery.ts`).
 */
export const MAX_TRIP_DAYS = 30;
export const MAX_TRAVELERS = 20;
/** Above the oldest human ever (122): keeps absurd ages out of the data, the forms say why. */
export const MAX_TRAVELER_AGE = 130;
/** Neutral message: only a client that goes around the forms gets it. */
export const travelerAge = z
  .number()
  .int()
  .min(0)
  .max(MAX_TRAVELER_AGE, `Un âge va de 0 à ${MAX_TRAVELER_AGE} ans.`);
const age = travelerAge;

export const tripFormSchema = z.object({
  destination: z.string().min(1),
  startDate: z.string().min(1),
  durationDays: z.number().int().min(1).max(MAX_TRIP_DAYS),
  numberOfPeople: z.number().int().min(1).max(MAX_TRAVELERS),
  ages: z
    .array(z.union([age, z.object({ value: age }).transform((o) => o.value)]))
    .max(MAX_TRAVELERS),
  intensity: z.enum(['chill', 'balanced', 'intense']),
  averagePrice: z.enum(['budget', 'mid', 'premium']),
  // No default: an omitted field must not wipe the interests seeded by the onboarding quiz.
  interests: z.array(z.string()).optional(),
  dietaryRestrictions: z
    .union([z.string(), z.array(z.string()).transform((arr) => arr.join(', '))])
    .optional()
    .nullable(),
  medicalConditions: z
    .union([z.string(), z.array(z.string()).transform((arr) => arr.join(', '))])
    .optional()
    .nullable(),
});

export type TripFormInput = z.infer<typeof tripFormSchema>;
