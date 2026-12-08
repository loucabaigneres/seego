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

/** Same bounds as the web and mobile forms. */
const MAX_TRIP_DAYS = 30;
const MAX_TRAVELERS = 20;
const age = z.number().int().min(0).max(110);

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
