import { pgEnum } from 'drizzle-orm/pg-core';

export const platformEnum = pgEnum('platform', ['tiktok', 'instagram', 'other']);
export const processingStatus = pgEnum('processing_status', ['pending', 'analyzed', 'failed']);
export const swipeDirectionEnum = pgEnum('swipe_direction', ['like', 'dislike']);
export const tripStatusEnum = pgEnum('trip_status', ['draft', 'finalized', 'archived']);
export const tripIntensityEnum = pgEnum('trip_intensity', ['chill', 'balanced', 'intense']);
export const averagePriceEnum = pgEnum('average_price', ['budget', 'mid', 'premium']);
export const paymentStatusEnum = pgEnum('payment_status', [
  'pending',
  'completed',
  'failed',
  'refunded',
]);
export const documentTypeEnum = pgEnum('document_type', ['free_summary', 'premium_guide']);
export const adminRoleActionEnum = pgEnum('admin_role_action', ['grant', 'revoke']);
/** Roles whose grants and revocations are traced in `admin_role_events`. */
export const managedRoleEnum = pgEnum('managed_role', ['admin', 'creator']);
export const creatorApplicationStatusEnum = pgEnum('creator_application_status', [
  'pending',
  'approved',
  'rejected',
]);
export const creatorTripStatusEnum = pgEnum('creator_trip_status', [
  'draft',
  'published',
  'unpublished',
]);
// Same values as `placeCategories` (catalogue), so a stop maps to its place as is.
export const creatorTripStopTypeEnum = pgEnum('creator_trip_stop_type', [
  'restaurant',
  'hotel',
  'activity',
  'other',
]);
export const creatorTripLinkTypeEnum = pgEnum('creator_trip_link_type', [
  'google_maps',
  'booking',
  'reservation',
  'website',
]);
export const creatorMediaTypeEnum = pgEnum('creator_media_type', ['photo', 'video']);
export const creatorMediaStatusEnum = pgEnum('creator_media_status', ['pending', 'ready']);
