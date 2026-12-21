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
