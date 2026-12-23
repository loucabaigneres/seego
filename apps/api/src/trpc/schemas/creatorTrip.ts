import { z } from 'zod';
import { MAX_MEDIA_PER_TRIP } from '../../lib/creatorMedia.js';

const positiveInt = z.number().int().positive();

export const tripIdSchema = z.object({ tripId: z.uuid() });
export const mediaIdSchema = z.object({ mediaId: z.uuid() });

/** Size and type are checked again by `validateMedia` and the bucket (signed headers). */
export const requestUploadSchema = z.object({
  tripId: z.uuid(),
  type: z.enum(['photo', 'video']),
  mime: z.string().max(100),
  size: positiveInt,
  durationMs: positiveInt.optional(),
  width: positiveInt.optional(),
  height: positiveInt.optional(),
  thumbnailSize: positiveInt.optional(), // JPEG poster, videos only
});

export const reorderMediaSchema = z.object({
  tripId: z.uuid(),
  // Every ready media of the trip, in the new order; the first one is the cover.
  mediaIds: z.array(z.uuid()).min(1).max(MAX_MEDIA_PER_TRIP),
});

export const TRIP_TRANSPORTS = ['train', 'ferry', 'bus', 'car', 'bike', 'walk'] as const;
export const TRIP_FEATURES = [
  'vegetarian',
  'vegan',
  'halal',
  'kosher',
  'gluten_free',
  'alcohol_free',
  'with_children',
  'reduced_mobility',
] as const;

/** Text of a draft: may be missing, an emptied field is stored as null. */
const draftText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((text) => text || null);

/** A draft may be incomplete: required fields are checked before publishing (T-950). */
export const saveDraftSchema = z.object({
  tripId: z.uuid(),
  draftStep: z.number().int().min(1).max(5), // wizard screen to resume on
  infos: z
    .object({
      title: draftText(120),
      country: draftText(100),
      region: draftText(100),
      durationDays: z.number().int().min(1).max(30),
      budgetPerPersonCents: z.number().int().min(0).max(100_000_00).nullable(),
      bestPeriod: draftText(60),
      transports: z.array(z.enum(TRIP_TRANSPORTS)).max(TRIP_TRANSPORTS.length),
      features: z.array(z.enum(TRIP_FEATURES)).max(TRIP_FEATURES.length),
      featuresNote: draftText(200),
      shortDescription: draftText(200),
    })
    .optional(),
});
