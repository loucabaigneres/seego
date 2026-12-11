import { schema } from '@seego/database';
import { and, asc, eq, inArray, like, ne, notInArray, or, sql } from 'drizzle-orm';
import type { db as appDb } from '../db.js';

const {
  account,
  accountErasure,
  activity,
  importedInspiration,
  legacyDiscoveryContent,
  paymentTransaction,
  placeDetails,
  places,
  session,
  swipes,
  trip,
  tripMembers,
  user,
  verification,
} = schema;

type Database = typeof appDb;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export interface OwnedTrip {
  id: string;
}

export interface OtherMember {
  tripId: string;
  userId: string;
  joinedAt: Date;
}

export interface OwnedTripsPlan {
  /** Group trips other members still use: they get a new owner. */
  transfers: { tripId: string; newOwnerId: string }[];
  /** Trips nobody else is in: soft-deleted with the account (kept, hidden by `deleted_at`). */
  deletions: string[];
}

/**
 * What happens to the trips the deleted user owns: a trip with other members goes to the member
 * who joined first, so they keep it; any other trip is soft-deleted.
 */
export function planOwnedTrips(owned: OwnedTrip[], otherMembers: OtherMember[]): OwnedTripsPlan {
  const plan: OwnedTripsPlan = { transfers: [], deletions: [] };
  for (const { id } of owned) {
    const [heir] = otherMembers
      .filter((member) => member.tripId === id)
      .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
    if (heir) plan.transfers.push({ tripId: id, newOwnerId: heir.userId });
    else plan.deletions.push(id);
  }
  return plan;
}

/**
 * Soft-deletes trips: they stay in the database with their days, activities and documents, hidden
 * everywhere by `deleted_at` (a trip already deleted keeps its date).
 */
async function softDeleteTrips(tx: Transaction, tripIds: string[]) {
  if (tripIds.length === 0) return;
  await tx
    .update(trip)
    .set({ deletedAt: sql`coalesce(${trip.deletedAt}, now())`, updatedAt: new Date() })
    .where(inArray(trip.id, tripIds));
}

/** Health and diet answers of the trips the user filled in: never kept after the account. */
async function clearSensitiveTripData(tx: Transaction, tripIds: string[]) {
  if (tripIds.length === 0) return;
  await tx
    .update(trip)
    .set({ dietaryRestrictions: null, medicalConditions: null })
    .where(inArray(trip.id, tripIds));
}

/** `ban_reason` of an anonymised account: marks it, and Better Auth refuses any sign-in. */
export const ACCOUNT_DELETED_REASON = 'account_deleted';

/** Name shown wherever an anonymised account still appears. */
export const DELETED_USER_NAME = 'Utilisateur supprimé';

/**
 * The `user` row once anonymised: nothing left that identifies the person. The e-mail stays unique
 * (`.invalid` is a reserved domain, it can never receive mail) and frees the real address for a
 * new account.
 */
export function anonymizedUser(userId: string, now: Date = new Date()) {
  return {
    name: DELETED_USER_NAME,
    email: `deleted-${userId}@deleted.invalid`,
    emailVerified: false,
    image: null,
    role: 'traveler',
    banned: true,
    banReason: ACCOUNT_DELETED_REASON,
    banExpires: null,
    updatedAt: now,
  };
}

/**
 * Places the user imported from inspirations are private to them: deleted, except those another
 * user's trip or swipe still points to, which are detached instead (they stay inactive, out of
 * the catalogue) so nobody else's itinerary breaks.
 */
async function deleteOwnedPlaces(tx: Transaction, userId: string) {
  const owned = await tx
    .select({ id: places.id })
    .from(places)
    .where(eq(places.ownerUserId, userId));
  const ownedIds = owned.map((place) => place.id);
  if (ownedIds.length === 0) return;

  const usedByActivities = await tx
    .selectDistinct({ id: activity.discoveryContentId })
    .from(activity)
    .where(inArray(activity.discoveryContentId, ownedIds));
  const usedBySwipes = await tx
    .selectDistinct({ id: swipes.discoveryContentId })
    .from(swipes)
    .where(inArray(swipes.discoveryContentId, ownedIds));
  const stillUsed = new Set(
    [...usedByActivities, ...usedBySwipes].map((row) => row.id).filter((id) => id !== null),
  );

  const toDelete = ownedIds.filter((id) => !stillUsed.has(id));
  if (toDelete.length > 0) await tx.delete(places).where(inArray(places.id, toDelete));
  if (stillUsed.size > 0) {
    const kept = [...stillUsed];
    // Nothing left that points to the user: the owner, the source URL (`imported:<userId>:<key>`,
    // see importedPlaces.ts) and the owner and URL of the migrated original row.
    await tx
      .update(places)
      .set({ ownerUserId: null, sourceUrl: sql`'deleted-import:' || ${places.id}` })
      .where(inArray(places.id, kept));
    await tx
      .update(placeDetails)
      .set({ details: sql`${placeDetails.details} #- '{legacy,owner_user_id}' #- '{legacy,url}'` })
      .where(inArray(placeDetails.placeId, kept));
  }
}

/** Better Auth's e-mail code types (`emailOTP` plugin), stored as `<type>-otp-<email>`. */
const OTP_TYPES = ['email-verification', 'sign-in', 'forget-password', 'change-email'] as const;

/**
 * Pending codes and links: the e-mail codes of this exact address, and the password reset links
 * (`reset-password:<token>`, the user ID in `value`).
 */
async function deleteVerifications(tx: Transaction, userId: string, email: string) {
  await tx.delete(verification).where(
    or(
      inArray(
        verification.identifier,
        OTP_TYPES.map((type) => `${type}-otp-${email}`),
      ),
      and(like(verification.identifier, 'reset-password:%'), eq(verification.value, userId)),
    ),
  );
}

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
 * The `user` row is anonymised, not deleted, so the user's trips stay in the database: soft-deleted
 * (`deleted_at`), still pointing to that anonymous row, without their health and diet answers.
 * Group trips other members use are handed over. Everything else that identifies the person is
 * erased: sign-in methods, sessions, swipes, imported inspirations and places, payments, pending
 * codes, and their memberships in other people's trips.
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
    await softDeleteTrips(tx, plan.deletions);
    await clearSensitiveTripData(tx, ownedIds);
    // Memberships in other people's trips (and in the trips just handed over) go; the ones of the
    // soft-deleted trips stay with them.
    await tx
      .delete(tripMembers)
      .where(
        plan.deletions.length === 0
          ? eq(tripMembers.userId, userId)
          : and(eq(tripMembers.userId, userId), notInArray(tripMembers.tripId, plan.deletions)),
      );

    await tx.delete(swipes).where(eq(swipes.userId, userId));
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
