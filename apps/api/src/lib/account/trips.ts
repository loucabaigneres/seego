import { schema } from '@seego/database';
import { and, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { db as appDb } from '../db.js';

const { trip } = schema;

/** A database or a transaction: all the helpers below only need `update`. */
export type TripExecutor = Pick<typeof appDb, 'update'>;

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
 * Health and diet answers of a trip: never kept once the trip is deleted or its owner is gone, as
 * that is health data we have no explicit consent (GDPR art. 9) to keep.
 */
export const SENSITIVE_TRIP_DATA = { dietaryRestrictions: null, medicalConditions: null } as const;

/**
 * Soft-deletes the live trips matching `where`: they stay in the database with their days,
 * activities, documents and members (kept to analyse and improve Seego), hidden everywhere by
 * `deleted_at`, but without their health and diet answers. The one soft delete shared by the
 * trip deletions (profile, group host) and the account deletion. Returns the trips deleted.
 */
export function softDeleteTrips(executor: TripExecutor, where: SQL | undefined) {
  const now = new Date();
  return executor
    .update(trip)
    .set({ deletedAt: now, updatedAt: now, ...SENSITIVE_TRIP_DATA })
    .where(and(where, isNull(trip.deletedAt)))
    .returning({ id: trip.id });
}

/** Clears the health and diet answers of trips (the ones that are kept, not deleted). */
export async function clearSensitiveTripData(executor: TripExecutor, tripIds: string[]) {
  if (tripIds.length === 0) return;
  await executor.update(trip).set(SENSITIVE_TRIP_DATA).where(inArray(trip.id, tripIds));
}

/**
 * Detaches soft-deleted trips from the person who owned them: each gets its own random owner ID,
 * so the kept trips can no longer be linked to the (anonymised) account, nor to its PostHog
 * profile, which uses the same user ID. `trip.user_id` has no foreign key, so this is allowed.
 */
export async function detachTripsFromOwner(executor: TripExecutor, tripIds: string[]) {
  if (tripIds.length === 0) return;
  await executor
    .update(trip)
    .set({ userId: sql`gen_random_uuid()::text` })
    .where(inArray(trip.id, tripIds));
}
