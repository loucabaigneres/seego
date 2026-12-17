import { waitlistLeads, waitlistReferrals } from '@seego/database';
import { count, eq, sql } from 'drizzle-orm';
import { env } from '../env.js';
import type { db as appDb } from './db.js';
import { user } from './tables.js';

/**
 * Waitlist referral leaderboard.
 *
 * Every waitlist member has a personal link to the web app (`<FRONTEND_URL>/?ref=<code>`).
 * A Seego account created through it counts one point for them (`waitlist_referrals`); the
 * newsletters show each member their rank through Resend contact properties.
 */

type Database = typeof appDb;

/** An account claimed later than this after its creation does not count (no old accounts). */
export const REFERRAL_CLAIM_WINDOW_MS = 7 * 24 * 3600 * 1000;

export const REFERRAL_CODE_PATTERN = /^[a-z0-9]{4,16}$/;

export function referralUrl(code: string) {
  return `${env.FRONTEND_URL.replace(/\/$/, '')}/?ref=${code}`;
}

export type LeaderboardEntry = {
  leadId: string;
  email: string;
  referralCode: string;
  referrals: number;
  /** Shared on ties (1, 2, 2, 4); null without any referral. */
  rank: number | null;
};

/** Ranks the members by referrals, most first; ties share a rank. */
export function rankReferrers(
  rows: { leadId: string; email: string; referralCode: string; referrals: number }[],
): LeaderboardEntry[] {
  const sorted = [...rows].sort(
    (a, b) => b.referrals - a.referrals || a.email.localeCompare(b.email),
  );
  let rank = 0;
  let previous = Number.NaN;
  return sorted.map((row, index) => {
    if (row.referrals !== previous) {
      rank = index + 1;
      previous = row.referrals;
    }
    return { ...row, rank: row.referrals > 0 ? rank : null };
  });
}

/** One sentence for the e-mail (Resend contact property `referral_summary`). */
export function referralSummary(entry: Pick<LeaderboardEntry, 'rank' | 'referrals'>) {
  if (entry.rank === null) {
    return 'Tu n’as encore fait venir personne : partage ton lien pour entrer dans le classement.';
  }
  const place = entry.rank === 1 ? '1er' : `${entry.rank}e`;
  const friends = `${entry.referrals} ami${entry.referrals > 1 ? 's' : ''} inscrit${entry.referrals > 1 ? 's' : ''}`;
  return `Tu es ${place} du classement avec ${friends} grâce à toi.`;
}

/** Every waitlist member with their referral count and rank. */
export async function loadLeaderboard(db: Database) {
  const referrals = count(waitlistReferrals.id);
  const rows = await db
    .select({
      leadId: waitlistLeads.id,
      email: waitlistLeads.email,
      referralCode: waitlistLeads.referralCode,
      referrals,
    })
    .from(waitlistLeads)
    .leftJoin(waitlistReferrals, eq(waitlistReferrals.referrerLeadId, waitlistLeads.id))
    .groupBy(waitlistLeads.id);
  return rankReferrers(rows.map((row) => ({ ...row, referrals: Number(row.referrals) })));
}

export type ClaimResult = 'counted' | 'already-counted' | 'unknown-code' | 'not-eligible';

/**
 * Credits the owner of `code` with the account `userId`. Only recent accounts count, never the
 * referrer's own, and an account counts once whatever link it comes back through.
 */
export async function claimReferral(
  db: Database,
  userId: string,
  code: string,
  now = new Date(),
): Promise<ClaimResult> {
  const normalized = code.trim().toLowerCase();
  if (!REFERRAL_CODE_PATTERN.test(normalized)) return 'unknown-code';

  const [lead] = await db
    .select({ id: waitlistLeads.id, email: waitlistLeads.email })
    .from(waitlistLeads)
    .where(eq(waitlistLeads.referralCode, normalized))
    .limit(1);
  if (!lead) return 'unknown-code';

  const [account] = await db
    .select({ email: user.email, createdAt: user.createdAt })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  if (!account) return 'not-eligible';
  if (account.email.trim().toLowerCase() === lead.email) return 'not-eligible';
  if (now.getTime() - account.createdAt.getTime() > REFERRAL_CLAIM_WINDOW_MS) return 'not-eligible';

  const inserted = await db
    .insert(waitlistReferrals)
    .values({ referrerLeadId: lead.id, referredUserId: userId })
    .onConflictDoNothing({ target: waitlistReferrals.referredUserId })
    .returning({ id: waitlistReferrals.id });
  return inserted.length > 0 ? 'counted' : 'already-counted';
}

/** Referral code of a lead, read back by e-mail (for a single contact upsert). */
export async function referralCodeOf(db: Database, email: string) {
  const [row] = await db
    .select({ code: waitlistLeads.referralCode })
    .from(waitlistLeads)
    .where(eq(sql`lower(${waitlistLeads.email})`, email.trim().toLowerCase()))
    .limit(1);
  return row?.code ?? null;
}
