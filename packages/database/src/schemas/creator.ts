import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { creatorApplicationStatusEnum } from '../enums.js';
import { user } from './auth.js';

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
