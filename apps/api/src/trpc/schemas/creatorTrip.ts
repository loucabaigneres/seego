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

export const MAX_STOPS_PER_DAY = 20;
const MAX_LINKS_PER_STOP = 5;

/** What the creator can tell about a stop, by type. */
export const STOP_FEATURES = {
  restaurant: ['vegan', 'vegetarian', 'halal', 'kosher', 'gluten_free', 'alcohol_free'],
  hotel: ['pets_allowed', 'reduced_mobility', 'with_children', 'vegan_breakfast', 'parking'],
  activity: ['reduced_mobility', 'with_children', 'pets_allowed', 'free'],
  other: ['reduced_mobility', 'pets_allowed'],
} as const;

const dayRef = {
  tripId: z.uuid(),
  dayNumber: z.number().int().min(1).max(30),
};

export const saveDaySchema = z.object({ ...dayRef, title: draftText(80) });

export const stopIdSchema = z.object({ tripId: z.uuid(), stopId: z.uuid() });

export const saveStopSchema = z
  .object({
    ...dayRef,
    stopId: z.uuid().optional(), // missing: a new stop, last of its day
    type: z.enum(['restaurant', 'hotel', 'activity', 'other']),
    name: z.string().trim().min(1).max(200),
    // May be missing for a place of the catalogue only, found again by its link.
    location: z
      .object({
        address: z.string().trim().min(1).max(500),
        city: draftText(200),
        country: draftText(200),
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
      .nullable(),
    startTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable(),
    durationMin: positiveInt.max(24 * 60).nullable(),
    priceCents: z.number().int().min(0).max(100_000_00).nullable(), // per person
    tip: draftText(1000),
    features: z.array(z.enum(Object.values(STOP_FEATURES).flat())).max(10),
    photoMediaId: z.uuid().nullable(),
    links: z
      .array(
        z.object({
          // Opened by travelers: web addresses only, never `javascript:` and the like.
          url: z.url({ protocol: /^https?$/ }).max(2000),
          type: z.enum(['google_maps', 'booking', 'reservation', 'website']),
          isAffiliate: z.boolean(),
        }),
      )
      .max(MAX_LINKS_PER_STOP),
  })
  .refine(
    ({ type, features }) =>
      features.every((feature) => (STOP_FEATURES[type] as readonly string[]).includes(feature)),
    { path: ['features'], message: 'Une particularité ne correspond pas au type d’étape.' },
  );
export type SaveStopInput = z.output<typeof saveStopSchema>;

export const reorderStopsSchema = z.object({
  ...dayRef,
  // Every stop of the day, in the new order.
  stopIds: z.array(z.uuid()).min(1).max(MAX_STOPS_PER_DAY),
});
