import {
  creatorProfile,
  creatorTrip,
  creatorTripDay,
  creatorTripMedia,
  creatorTripStop,
  user,
} from '@seego/database';
import { and, desc, eq, isNull, sql, sum, type SQL } from 'drizzle-orm';
import type { loadDays } from '../trpc/routers/creatorTripItinerary.js';
import type { Db } from '../trpc/routers/creatorTripLock.js';
import { mediaUrl } from './storage.js';

/** Neither revoked nor banned; a deleted account is anonymised as a banned one. */
export const isPublicCreator = and(
  isNull(creatorProfile.revokedAt),
  sql`${user.banned} is not true`,
);

/** The only trips travelers may see. Needs `creatorProfile` and `user` joined. */
export const isPublicTrip = and(
  eq(creatorTrip.status, 'published'),
  isNull(creatorTrip.deletedAt),
  isPublicCreator,
);

/** Public identity: the handle, never the account's name, which may be a real one. */
export const publicAuthor = {
  handle: creatorProfile.handle,
  avatarUrl: sql<string | null>`coalesce(${creatorProfile.avatarUrl}, ${user.image})`,
};

/** Published trips as cards; the caller adds the order and the page, then maps `toCard`. */
export const selectTripCards = (db: Db, where?: SQL) =>
  db
    .select({
      id: creatorTrip.id,
      title: creatorTrip.title,
      country: creatorTrip.country,
      region: creatorTrip.region,
      durationDays: creatorTrip.durationDays,
      priceCents: creatorTrip.priceCents,
      likeCount: creatorTrip.likeCount,
      copyCount: creatorTrip.copyCount,
      stopCount: sql<number>`(select count(*)::int from ${creatorTripStop} inner join ${creatorTripDay} on ${creatorTripDay.id} = ${creatorTripStop.dayId} where ${creatorTripDay.tripId} = ${creatorTrip.id})`,
      freeDayCount: sql<number>`(select count(*)::int from ${creatorTripDay} where ${creatorTripDay.tripId} = ${creatorTrip.id} and ${creatorTripDay.isFree})`,
      ...publicAuthor,
      coverType: creatorTripMedia.type,
      coverKey: creatorTripMedia.objectKey,
      coverThumbnailKey: creatorTripMedia.thumbnailKey,
    })
    .from(creatorTrip)
    .innerJoin(creatorProfile, eq(creatorProfile.userId, creatorTrip.creatorId))
    .innerJoin(user, eq(user.id, creatorTrip.creatorId))
    .leftJoin(
      creatorTripMedia,
      and(
        eq(creatorTripMedia.tripId, creatorTrip.id),
        eq(creatorTripMedia.isCover, true),
        eq(creatorTripMedia.status, 'ready'),
      ),
    )
    .where(and(isPublicTrip, where));

export function toCard({
  coverType,
  coverKey,
  coverThumbnailKey,
  handle,
  avatarUrl,
  ...trip
}: Awaited<ReturnType<typeof selectTripCards>>[number]) {
  // A video is shown by its poster; an old one without any leaves the card without a picture.
  const imageKey = coverType === 'video' ? coverThumbnailKey : coverKey;
  return {
    ...trip,
    cover: coverType && { type: coverType, imageUrl: imageKey ? mediaUrl(imageKey) : null },
    creator: { handle, avatarUrl },
  };
}

/** Creators with at least one published trip, the most liked first. */
export function selectCreators(db: Db, limit: number, where?: SQL) {
  const likeCount = sum(creatorTrip.likeCount).mapWith(Number);
  return db
    .select({ ...publicAuthor, likeCount })
    .from(creatorTrip)
    .innerJoin(creatorProfile, eq(creatorProfile.userId, creatorTrip.creatorId))
    .innerJoin(user, eq(user.id, creatorTrip.creatorId))
    .where(and(isPublicTrip, where))
    .groupBy(creatorProfile.userId, user.id)
    .orderBy(desc(likeCount), desc(sql`max(${creatorTrip.publishedAt})`), creatorProfile.handle)
    .limit(limit);
}

type Day = Awaited<ReturnType<typeof loadDays>>[number];
type FreeDay = Omit<Day, 'isFree'> & { isFree: true };
type LockedDay = Pick<Day, 'dayNumber' | 'title'> & { isFree: false };

/** Locked days are rebuilt field by field, so nothing added to a stop later can leak. */
export const lockDays = (days: Day[]): (FreeDay | LockedDay)[] =>
  days.map((day) =>
    day.isFree
      ? { ...day, isFree: true }
      : { dayNumber: day.dayNumber, title: day.title, isFree: false },
  );
