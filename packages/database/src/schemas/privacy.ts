import { pgSchema, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Schema kept out of the backups: `db-backup.yml` only dumps `public` and `drizzle`, so a restore
 * (`pg_restore --clean`) never drops or rewinds what is here.
 */
export const privacy = pgSchema('privacy');

/**
 * Accounts erased by `deleteAccount` (GDPR right to erasure). A backup taken before an erasure
 * still holds the account: after any restore, `apps/api/src/scripts/apply-erasures.ts` erases
 * every account listed here again, before the API goes back online. Only the user ID is kept
 * (no e-mail), and only while a backup may still hold the account: `db-backup.yml` purges the
 * rows older than the backup retention plus a margin.
 */
export const accountErasure = privacy.table('account_erasure', {
  userId: text('user_id').primaryKey(),
  erasedAt: timestamp('erased_at', { withTimezone: true }).defaultNow().notNull(),
});
