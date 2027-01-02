import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  creatorApplicationStatusEnum,
  creatorMediaStatusEnum,
  creatorMediaTypeEnum,
  creatorTripLinkTypeEnum,
  creatorTripStatusEnum,
  creatorTripStopTypeEnum,
} from '../enums.js';
import { user } from './auth.js';
import { places } from './catalogue.js';

/** Links to a creator's social accounts (https URLs, checked by host in the API). */
export type SocialLinks = { instagram?: string; tiktok?: string; youtube?: string };

/**
 * Public identity of a creator. Kept when the role is revoked (`revokedAt` set) so a later
 * grant restores it as it was. `avatarUrl` null means the account picture (`user.image`).
 */
export const creatorProfile = pgTable('creator_profile', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  // Lowercase, ^[a-z0-9._]{3,30}$ (normalised by the API).
  handle: varchar('handle', { length: 30 }).notNull().unique(),
  bio: varchar('bio', { length: 300 }),
  avatarUrl: text('avatar_url'),
  socialLinks: jsonb('social_links').$type<SocialLinks>().notNull().default({}),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

/** Requests to become a creator, decided by an admin. One pending request per account. */
export const creatorApplication = pgTable(
  'creator_application',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    handle: varchar('handle', { length: 30 }).notNull(),
    socialLinks: jsonb('social_links').$type<SocialLinks>().notNull(),
    message: varchar('message', { length: 1000 }).notNull(),
    status: creatorApplicationStatusEnum('status').notNull().default('pending'),
    rejectionReason: varchar('rejection_reason', { length: 500 }),
    decidedByUserId: text('decided_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('creator_application_one_pending_idx')
      .on(table.userId)
      .where(sql`status = 'pending'`),
    index('creator_application_created_at_idx').on(table.createdAt),
  ],
);

/**
 * A trip published by a creator: content, not a personal `trip`. A draft is filled screen by
 * screen, so most fields are nullable; the API checks completeness before publishing.
 * Prices are in euro cents (stored, not charged yet).
 */
export const creatorTrip = pgTable(
  'creator_trip',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    creatorId: text('creator_id')
      .notNull()
      .references(() => creatorProfile.userId, { onDelete: 'cascade' }),
    title: varchar('title', { length: 120 }),
    country: text('country'),
    region: text('region'),
    durationDays: smallint('duration_days').notNull().default(1),
    budgetPerPersonCents: integer('budget_per_person_cents'),
    bestPeriod: varchar('best_period', { length: 60 }), // free text, e.g. « Mai à juin »
    transports: text('transports')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`), // slugs
    features: text('features')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`), // slugs: diet, audience, accessibility
    featuresNote: varchar('features_note', { length: 200 }),
    shortDescription: varchar('short_description', { length: 200 }),
    priceCents: integer('price_cents'),
    likeCount: integer('like_count').notNull().default(0),
    copyCount: integer('copy_count').notNull().default(0),
    status: creatorTripStatusEnum('status').notNull().default('draft'),
    draftStep: smallint('draft_step').notNull().default(1), // wizard screen to resume on
    firstPublishedAt: timestamp('first_published_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    unpublishedAt: timestamp('unpublished_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check('creator_trip_duration_check', sql`${t.durationDays} BETWEEN 1 AND 30`),
    check('creator_trip_draft_step_check', sql`${t.draftStep} BETWEEN 1 AND 5`),
    check('creator_trip_budget_check', sql`${t.budgetPerPersonCents} >= 0`),
    check('creator_trip_price_check', sql`${t.priceCents} >= 0`),
    check('creator_trip_counts_check', sql`${t.likeCount} >= 0 AND ${t.copyCount} >= 0`),
    index('creator_trip_creator_idx')
      .on(t.creatorId, t.updatedAt.desc())
      .where(sql`${t.deletedAt} IS NULL`),
    index('creator_trip_published_idx')
      .on(t.status, t.publishedAt.desc())
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const creatorTripDay = pgTable(
  'creator_trip_day',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => creatorTrip.id, { onDelete: 'cascade' }),
    dayNumber: smallint('day_number').notNull(),
    title: varchar('title', { length: 80 }), // city or title of the day
    isFree: boolean('is_free').notNull().default(false), // offered in full before purchase
  },
  (t) => [
    unique('creator_trip_day_number_unique').on(t.tripId, t.dayNumber),
    check('creator_trip_day_number_check', sql`${t.dayNumber} >= 1`),
  ],
);

/** Photo or video uploaded to object storage (presigned PUT); `ready` once checked. */
export const creatorTripMedia = pgTable(
  'creator_trip_media',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => creatorTrip.id, { onDelete: 'cascade' }),
    objectKey: text('object_key').notNull().unique(),
    thumbnailKey: text('thumbnail_key'), // JPEG poster of a video, made on the phone
    provider: text('provider').notNull().default('r2'),
    type: creatorMediaTypeEnum('type').notNull(),
    position: smallint('position').notNull().default(0),
    isCover: boolean('is_cover').notNull().default(false),
    durationMs: integer('duration_ms'),
    width: integer('width'),
    height: integer('height'),
    sizeBytes: integer('size_bytes'),
    status: creatorMediaStatusEnum('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('creator_trip_media_trip_idx').on(t.tripId, t.position),
    uniqueIndex('creator_trip_media_one_cover_idx')
      .on(t.tripId)
      .where(sql`${t.isCover}`),
  ],
);

export const creatorTripStop = pgTable(
  'creator_trip_stop',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    dayId: uuid('day_id')
      .notNull()
      .references(() => creatorTripDay.id, { onDelete: 'cascade' }),
    position: smallint('position').notNull(),
    type: creatorTripStopTypeEnum('type').notNull(),
    placeId: uuid('place_id')
      .notNull()
      .references(() => places.id, { onDelete: 'restrict' }),
    startTime: time('start_time'),
    durationMin: integer('duration_min'),
    priceCents: integer('price_cents'), // indicative, per person
    tip: varchar('tip', { length: 1000 }),
    features: text('features')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`), // slugs, depend on the type
    photoMediaId: uuid('photo_media_id').references(() => creatorTripMedia.id, {
      onDelete: 'set null',
    }),
  },
  (t) => [
    unique('creator_trip_stop_position_unique').on(t.dayId, t.position),
    index('creator_trip_stop_place_idx').on(t.placeId),
    check('creator_trip_stop_price_check', sql`${t.priceCents} >= 0`),
  ],
);

export const creatorTripLink = pgTable(
  'creator_trip_link',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    stopId: uuid('stop_id')
      .notNull()
      .references(() => creatorTripStop.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    type: creatorTripLinkTypeEnum('type').notNull(),
    isAffiliate: boolean('is_affiliate').notNull().default(false), // shown to travellers
    position: smallint('position').notNull().default(0),
  },
  (t) => [index('creator_trip_link_stop_idx').on(t.stopId)],
);
