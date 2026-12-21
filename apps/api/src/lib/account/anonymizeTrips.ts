import { schema } from '@seego/database';
import { and, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import type { db as appDb } from '../db.js';
import { SENSITIVE_TRIP_DATA } from './trips.js';

const { activity, generatedDocument, trip, tripDay, tripMembers, userOnboarding } = schema;

type Database = typeof appDb;

/** How long a deleted trip stays as it was, for analysis, before it is anonymised. */
export const RETENTION_MONTHS = 24;

const BATCH_SIZE = 500;

/** Lock key serialising the runs (an arbitrary constant, used nowhere else). */
const ANONYMIZATION_LOCK = 875_000_002;

/** Title kept on an activity the user wrote themselves, whose text is dropped. */
export const CUSTOM_ACTIVITY_TITLE = 'Activité personnalisée';

/** Trips deleted before this date are due for anonymisation. */
export function retentionCutoff(now: Date = new Date()): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - RETENTION_MONTHS);
  return cutoff;
}

const toMonth = (column: Parameters<typeof sql>[1]) => sql`date_trunc('month', ${column})`;

/**
 * Anonymises deleted trips: everything that could point to a person is erased, the rest is kept
 * for statistics.
 *
 * Erased: the title and free text (day summaries, custom activities), the travellers' ages, the
 * invite code, the owner (a fresh random ID), the members, the generated documents (their rows:
 * the PDF files themselves are not stored yet) and the link to the quiz answers' author.
 * Generalised: every date goes down to its month.
 * Kept: destination, duration, intensity, price level, number of people, interests, status and
 * the activities taken from the catalogue (public places).
 */
export async function anonymizeTrips(
  tx: Pick<Database, 'update' | 'delete' | 'select'>,
  tripIds: string[],
  now: Date = new Date(),
) {
  if (tripIds.length === 0) return;

  await tx
    .update(trip)
    .set({
      userId: sql`gen_random_uuid()::text`,
      title: null,
      ages: null,
      inviteCode: null,
      inviteCodeExpiresAt: null,
      ...SENSITIVE_TRIP_DATA,
      startDate: sql`date_trunc('month', ${trip.startDate})::date`,
      createdAt: toMonth(trip.createdAt),
      updatedAt: toMonth(trip.updatedAt),
      deletedAt: toMonth(trip.deletedAt),
      anonymizedAt: now,
    })
    .where(inArray(trip.id, tripIds));

  await tx
    .update(tripDay)
    .set({ targetDate: sql`date_trunc('month', ${tripDay.targetDate})::date`, summary: null })
    .where(inArray(tripDay.tripId, tripIds));

  const days = await tx
    .select({ id: tripDay.id })
    .from(tripDay)
    .where(inArray(tripDay.tripId, tripIds));
  if (days.length > 0) {
    await tx
      .update(activity)
      .set({
        title: CUSTOM_ACTIVITY_TITLE,
        description: null,
        locationName: null,
        coordinates: null,
      })
      .where(
        and(
          inArray(
            activity.tripDayId,
            days.map((day) => day.id),
          ),
          isNull(activity.discoveryContentId),
        ),
      );
  }

  await tx.delete(generatedDocument).where(inArray(generatedDocument.tripId, tripIds));
  await tx.delete(tripMembers).where(inArray(tripMembers.tripId, tripIds));
  await tx
    .update(userOnboarding)
    .set({ userId: null })
    .where(inArray(userOnboarding.tripId, tripIds));
}

/**
 * Anonymises every trip deleted for more than `RETENTION_MONTHS`, in batches, one transaction
 * each. Idempotent (`anonymized_at` marks the trips already done). Returns how many it did.
 */
export async function anonymizeExpiredTrips(db: Database, now: Date = new Date()) {
  const cutoff = retentionCutoff(now);
  let total = 0;
  for (;;) {
    const done = await db.transaction(async (tx) => {
      // One run at a time, even with several API instances.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${ANONYMIZATION_LOCK})`);
      const due = await tx
        .select({ id: trip.id })
        .from(trip)
        .where(
          and(isNotNull(trip.deletedAt), lt(trip.deletedAt, cutoff), isNull(trip.anonymizedAt)),
        )
        .limit(BATCH_SIZE);
      await anonymizeTrips(
        tx,
        due.map((row) => row.id),
        now,
      );
      return due.length;
    });
    total += done;
    if (done < BATCH_SIZE) return total;
  }
}
