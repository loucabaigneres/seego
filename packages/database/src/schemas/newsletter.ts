import { index, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth.js';
import { waitlistLeads } from './waitlist.js';

/**
 * Newsletter campaigns sent to the waitlist (see `apps/api/src/lib/newsletter/`).
 *
 * Templates live on Resend; these tables only keep what Resend cannot tell us:
 * which template a broadcast came from (so a sent edition moves to the "Envoyés" folder),
 * the polls embedded in the e-mails with their votes, and the waitlist referrals.
 */

/** One broadcast created from the back-office, with the template it was built from. */
export const newsletterBroadcasts = pgTable('newsletter_broadcasts', {
  broadcastId: text('broadcast_id').primaryKey(),
  templateId: text('template_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
});

export type NewsletterPollOption = { key: string; label: string };

/** A question asked in a newsletter ("duel", "C'est toi qui décides"). */
export const newsletterPolls = pgTable('newsletter_polls', {
  id: uuid('id').primaryKey().defaultRandom(),
  question: text('question').notNull(),
  options: jsonb('options').$type<NewsletterPollOption[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  // Votes are refused once set.
  closedAt: timestamp('closed_at', { withTimezone: true }),
});

/** One vote per subscriber and poll; voting again changes the answer. */
export const newsletterVotes = pgTable(
  'newsletter_votes',
  {
    pollId: uuid('poll_id')
      .notNull()
      .references(() => newsletterPolls.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    optionKey: text('option_key').notNull(),
    votedAt: timestamp('voted_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.pollId, table.email] })],
);

/**
 * A Seego account created on the web app through a waitlist member's personal link
 * (`app.seego.fr/?ref=<referral_code>`). An account counts once, for one referrer.
 */
export const waitlistReferrals = pgTable(
  'waitlist_referrals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    referrerLeadId: uuid('referrer_lead_id')
      .notNull()
      .references(() => waitlistLeads.id, { onDelete: 'cascade' }),
    referredUserId: text('referred_user_id')
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('waitlist_referrals_referrer_idx').on(table.referrerLeadId)],
);
