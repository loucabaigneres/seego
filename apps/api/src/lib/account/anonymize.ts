import { schema } from '@seego/database';
import { and, eq, inArray, like, or, sql } from 'drizzle-orm';
import type { db as appDb } from '../db.js';

const { activity, creatorTripStop, placeDetails, places, swipes, verification } = schema;

type Database = typeof appDb;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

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
 * Places the user imported from inspirations, or added as a creator, are private to them:
 * deleted, except those a trip, a creator trip or a swipe still points to, which are detached
 * instead (they stay inactive, out of the catalogue) so no itinerary breaks.
 */
export async function deleteOwnedPlaces(tx: Transaction, userId: string) {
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
  // Their foreign key forbids the deletion: it would roll back the whole erasure.
  const usedByCreatorStops = await tx
    .selectDistinct({ id: creatorTripStop.placeId })
    .from(creatorTripStop)
    .where(inArray(creatorTripStop.placeId, ownedIds));
  const stillUsed = new Set(
    [...usedByActivities, ...usedBySwipes, ...usedByCreatorStops]
      .map((row) => row.id)
      .filter((id) => id !== null),
  );

  const toDelete = ownedIds.filter((id) => !stillUsed.has(id));
  if (toDelete.length > 0) await tx.delete(places).where(inArray(places.id, toDelete));
  if (stillUsed.size > 0) {
    const kept = [...stillUsed];
    // Nothing left that points to the user: the owner, the source URL (`imported:<userId>:<key>`
    // or `creator:<userId>:<key>`) and the owner and URL of the migrated original row.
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
export async function deleteVerifications(tx: Transaction, userId: string, email: string) {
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
