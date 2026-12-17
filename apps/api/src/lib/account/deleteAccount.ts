import { schema } from '@seego/database';
import { and, asc, eq, inArray, like, ne, or, sql } from 'drizzle-orm';
import type { db as appDb } from '../db.js';

const {
  accountErasure,
  activity,
  discoverySessions,
  generatedDocument,
  importedInspiration,
  legacyDiscoveryContent,
  paymentTransaction,
  placeDetails,
  places,
  swipes,
  trip,
  tripDay,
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
  /** Trips nobody else is in: deleted with the account. */
  deletions: string[];
}

/**
 * What happens to the trips the deleted user owns: a trip with other members goes to the member
 * who joined first, so they keep it; any other trip is deleted.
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

/** Deletes trips with everything hanging off them (days, activities, documents, payments). */
async function deleteTrips(tx: Transaction, tripIds: string[]) {
  if (tripIds.length === 0) return;
  const days = tx.select({ id: tripDay.id }).from(tripDay).where(inArray(tripDay.tripId, tripIds));
  await tx.delete(activity).where(inArray(activity.tripDayId, days));
  await tx.delete(tripDay).where(inArray(tripDay.tripId, tripIds));
  await tx.delete(generatedDocument).where(inArray(generatedDocument.tripId, tripIds));
  await tx.delete(paymentTransaction).where(inArray(paymentTransaction.tripId, tripIds));
  // trip_members and user_onboarding follow by cascade.
  await tx.delete(trip).where(inArray(trip.id, tripIds));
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
  deletedTrips: number;
  transferredTrips: number;
}

/**
 * Erases a user and their data (GDPR right to erasure, App Store guideline 5.1.1(v)), in one
 * transaction: either everything goes or nothing does. Several tables hold a `user_id` without a
 * foreign key, so they are cleaned here explicitly; the rest follows by cascade when the `user`
 * row goes (sessions, linked accounts, trip memberships, onboarding answers).
 *
 * The user ID is recorded in `privacy.account_erasure`, out of the backups, so that a restore can
 * run this again for every account erased since the backup. Idempotent: an absent user is a no-op.
 */
export async function deleteAccount(db: Database, userId: string): Promise<DeleteAccountResult> {
  return db.transaction(async (tx) => {
    // One deletion at a time: a group trip's heir cannot be erased while the trip is handed to
    // them (trip.user_id has no foreign key). Deletions are rare, the wait is negligible.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${ACCOUNT_DELETION_LOCK})`);

    const [account] = await tx.select({ email: user.email }).from(user).where(eq(user.id, userId));
    if (!account) return { deletedTrips: 0, transferredTrips: 0 };

    // Trips the user owns, soft-deleted ones included.
    const owned = await tx.select({ id: trip.id }).from(trip).where(eq(trip.userId, userId));
    const ownedIds = owned.map((row) => row.id);
    const otherMembers =
      ownedIds.length === 0
        ? []
        : await tx
            .select({
              tripId: tripMembers.tripId,
              userId: tripMembers.userId,
              joinedAt: tripMembers.joinedAt,
            })
            .from(tripMembers)
            .where(and(inArray(tripMembers.tripId, ownedIds), ne(tripMembers.userId, userId)))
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
    await deleteTrips(tx, plan.deletions);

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
    await deleteVerifications(tx, userId, account.email);

    // Backups taken before now still hold the account: the journal lets a restore erase it again
    // (scripts/apply-erasures.ts). Written in this transaction, so only a done erasure is listed.
    await tx.insert(accountErasure).values({ userId }).onConflictDoNothing();
    await tx.delete(user).where(eq(user.id, userId));

    return { deletedTrips: plan.deletions.length, transferredTrips: plan.transfers.length };
  });
}
