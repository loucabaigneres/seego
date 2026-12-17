import { schema } from '@seego/database';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { db as appDb } from '../db.js';
import {
  ACCOUNT_DELETED_REASON,
  anonymizedUser,
  deleteOwnedPlaces,
  deleteVerifications,
} from './anonymize.js';
import {
  clearSensitiveTripData,
  detachTripsFromOwner,
  planOwnedTrips,
  softDeleteTrips,
} from './trips.js';

const {
  account,
  accountErasure,
  activity,
  discoverySessions,
  generatedDocument,
  importedInspiration,
  legacyDiscoveryContent,
  paymentTransaction,
  session,
  swipes,
  trip,
  tripMembers,
  user,
  userOnboarding,
} = schema;

type Database = typeof appDb;

/** Lock key serialising account deletions (an arbitrary constant, used nowhere else). */
const ACCOUNT_DELETION_LOCK = 875_000_001;

/** Word the user types to confirm; the API checks it so a stray call cannot erase an account. */
export const DELETE_CONFIRMATION = 'SUPPRIMER';

/** Same window as Better Auth's `freshAge`: older sessions must sign in again first. */
const FRESH_SESSION_MS = 24 * 60 * 60 * 1000;

export function isSessionFresh(createdAt: Date, now: number = Date.now()): boolean {
  return now - createdAt.getTime() < FRESH_SESSION_MS;
}

export interface DeleteAccountResult {
  /** Trips soft-deleted with the account. */
  deletedTrips: number;
  transferredTrips: number;
}

/**
 * Deletes a user's account (GDPR right to erasure, App Store guideline 5.1.1(v)) in one
 * transaction: either everything is done or nothing is.
 *
 * The `user` row is anonymised, not deleted, so the user's trips stay in the database to analyse
 * and improve Seego: soft-deleted (`deleted_at`), without their health and diet answers, and
 * detached from the person (a random owner ID each, no membership left). Group trips other
 * members use are handed over. Everything else that identifies the person is erased: sign-in
 * methods, sessions, swipes, quiz answers, imported inspirations and places, payments, pending
 * codes, and their memberships in trips.
 *
 * The user ID is recorded in `privacy.account_erasure`, out of the backups, so that a restore can
 * run this again for every account deleted since the backup. Idempotent: an absent or already
 * anonymised user is a no-op.
 */
export async function deleteAccount(db: Database, userId: string): Promise<DeleteAccountResult> {
  return db.transaction(async (tx) => {
    // One deletion at a time: a group trip's heir cannot be erased while the trip is handed to
    // them (trip.user_id has no foreign key). Deletions are rare, the wait is negligible.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${ACCOUNT_DELETION_LOCK})`);

    const [existing] = await tx
      .select({ email: user.email, banReason: user.banReason })
      .from(user)
      .where(eq(user.id, userId));
    if (!existing || existing.banReason === ACCOUNT_DELETED_REASON) {
      return { deletedTrips: 0, transferredTrips: 0 };
    }

    // Trips the user owns, soft-deleted ones included.
    const owned = await tx
      .select({ id: trip.id, deletedAt: trip.deletedAt })
      .from(trip)
      .where(eq(trip.userId, userId));
    const ownedIds = owned.map((row) => row.id);
    // Only a live trip is handed over: a group trip its host already deleted keeps its members
    // but stays deleted, with the anonymised account.
    const liveIds = owned.filter((row) => row.deletedAt === null).map((row) => row.id);
    const otherMembers =
      liveIds.length === 0
        ? []
        : await tx
            .select({
              tripId: tripMembers.tripId,
              userId: tripMembers.userId,
              joinedAt: tripMembers.joinedAt,
            })
            .from(tripMembers)
            .where(and(inArray(tripMembers.tripId, liveIds), ne(tripMembers.userId, userId)))
            .orderBy(asc(tripMembers.joinedAt));
    const plan = planOwnedTrips(owned, otherMembers);

    for (const { tripId, newOwnerId } of plan.transfers) {
      const promoted = await tx
        .update(tripMembers)
        .set({ role: 'owner' })
        .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, newOwnerId)))
        .returning({ id: tripMembers.id });
      // Never hand a trip to a member who is gone: the whole deletion rolls back instead.
      if (promoted.length === 0) throw new Error(`Trip ${tripId}: heir ${newOwnerId} not found`);
      await tx.update(trip).set({ userId: newOwnerId }).where(eq(trip.id, tripId));
    }
    await softDeleteTrips(tx, inArray(trip.id, plan.deletions));
    await clearSensitiveTripData(tx, ownedIds);
    // The trips that stay (soft-deleted now or before) no longer point to the person: no owner ID,
    // no membership, no quiz answers (the cascade of the `user` row no longer fires).
    const handedOver = new Set(plan.transfers.map((transfer) => transfer.tripId));
    await detachTripsFromOwner(
      tx,
      ownedIds.filter((id) => !handedOver.has(id)),
    );
    await tx.delete(tripMembers).where(eq(tripMembers.userId, userId));
    await tx.delete(userOnboarding).where(eq(userOnboarding.userId, userId));

    await tx.delete(swipes).where(eq(swipes.userId, userId));
    // Swipe sessions (their swipes follow by cascade), group trips handed over included.
    await tx.delete(discoverySessions).where(eq(discoverySessions.userId, userId));
    await tx.delete(importedInspiration).where(eq(importedInspiration.userId, userId));
    await tx.delete(paymentTransaction).where(eq(paymentTransaction.userId, userId));
    await deleteOwnedPlaces(tx, userId);
    // Imports archived before the catalogue migration: the archive is read-only, except for
    // this erasure, which migration 0010 allows for this transaction only.
    await tx.execute(sql`SET LOCAL seego.legacy_erasure = 'on'`);
    await tx.delete(legacyDiscoveryContent).where(eq(legacyDiscoveryContent.ownerUserId, userId));
    await deleteVerifications(tx, userId, existing.email);
    // Sign-in methods (password, Apple / Google links and tokens) and open sessions (IP, browser).
    await tx.delete(account).where(eq(account.userId, userId));
    await tx.delete(session).where(eq(session.userId, userId));

    // Backups taken before now still hold the account: the journal lets a restore erase it again
    // (scripts/apply-erasures.ts). Written in this transaction, so only a done erasure is listed.
    await tx.insert(accountErasure).values({ userId }).onConflictDoNothing();
    await tx.update(user).set(anonymizedUser(userId)).where(eq(user.id, userId));

    return { deletedTrips: plan.deletions.length, transferredTrips: plan.transfers.length };
  });
}
