import {
  creatorProfile,
  creatorTrip,
  creatorTripDay,
  creatorTripMedia,
  user,
} from '@seego/database';
import { and, asc, desc, eq, sql, type AnyColumn } from 'drizzle-orm';
import { escapeLike } from '../../lib/escapeLike.js';
import {
  isPublicCreator,
  isPublicTrip,
  lockDays,
  publicAuthor,
  selectCreators,
  selectTripCards,
  toCard,
} from '../../lib/publicTrips.js';
import { mediaUrl } from '../../lib/storage.js';
import { createTRPCRouter, publicProcedure, rateLimited } from '../init.js';
import { creatorHandleSchema, feedSchema, searchCreatorsSchema } from '../schemas/creators.js';
import { tripIdSchema } from '../schemas/creatorTrip.js';
import { loadDays } from './creatorTripItinerary.js';
import { notFound, TRIP_NOT_FOUND } from './creatorTripLock.js';

const PAGE_SIZE = 10;
const TOP_SIZE = 10;
const SEARCH_SIZE = 20;

/** `creators.*`: what travelers see of the creators and their published trips, guests included. */
export const creatorsRouter = createTRPCRouter({
  /**
   * Published trips, the most liked or copied first.
   * shortcut: the cursor is an offset, a like between two pages may repeat or skip a trip (the
   * app drops repeats); use a keyset if the feed grows to many pages.
   */
  feed: publicProcedure.input(feedSchema).query(async ({ ctx, input }) => {
    const offset = input.cursor ?? 0;
    const rows = await selectTripCards(ctx.db)
      .orderBy(
        desc(input.sort === 'likes' ? creatorTrip.likeCount : creatorTrip.copyCount),
        desc(creatorTrip.publishedAt),
        desc(creatorTrip.id),
      )
      .limit(PAGE_SIZE + 1)
      .offset(offset);
    return {
      trips: rows.slice(0, PAGE_SIZE).map(toCard),
      nextCursor: rows.length > PAGE_SIZE ? offset + PAGE_SIZE : null,
    };
  }),

  /** The most liked creators. */
  top: publicProcedure.query(({ ctx }) => selectCreators(ctx.db, TOP_SIZE)),

  /**
   * Creators by handle, trips by title or place. Day titles are public; the addresses are not
   * searched: a match would tell what a locked day holds.
   */
  search: publicProcedure
    .use(rateLimited('creatorsSearch', 60))
    .input(searchCreatorsSchema)
    .query(async ({ ctx, input }) => {
      const pattern = `%${escapeLike(input.q.replace(/^@/, ''))}%`;
      const matches = (column: AnyColumn) => sql`unaccent(${column}) ilike unaccent(${pattern})`;
      const [creators, trips] = await Promise.all([
        selectCreators(ctx.db, SEARCH_SIZE, matches(creatorProfile.handle)),
        selectTripCards(
          ctx.db,
          sql`(${matches(creatorTrip.title)} or ${matches(creatorTrip.country)} or ${matches(creatorTrip.region)} or exists (select 1 from ${creatorTripDay} where ${creatorTripDay.tripId} = ${creatorTrip.id} and ${matches(creatorTripDay.title)}))`,
        )
          .orderBy(desc(creatorTrip.likeCount), desc(creatorTrip.publishedAt))
          .limit(SEARCH_SIZE),
      ]);
      return { creators, trips: trips.map(toCard) };
    }),

  profile: publicProcedure.input(creatorHandleSchema).query(async ({ ctx, input }) => {
    const [profile] = await ctx.db
      .select({
        userId: creatorProfile.userId,
        ...publicAuthor,
        bio: creatorProfile.bio,
        socialLinks: creatorProfile.socialLinks,
      })
      .from(creatorProfile)
      .innerJoin(user, eq(user.id, creatorProfile.userId))
      .where(and(eq(creatorProfile.handle, input.handle), isPublicCreator))
      .limit(1);
    if (!profile) return notFound('Créateur introuvable.');

    const { userId, ...creator } = profile;
    const trips = await selectTripCards(ctx.db, eq(creatorTrip.creatorId, userId)).orderBy(
      desc(creatorTrip.publishedAt),
    );
    return {
      ...creator,
      stats: {
        trips: trips.length,
        likes: trips.reduce((total, trip) => total + trip.likeCount, 0),
        copies: trips.reduce((total, trip) => total + trip.copyCount, 0),
      },
      trips: trips.map(toCard),
    };
  }),

  /** A trip's page: only the offered days come with their stops. */
  trip: publicProcedure.input(tripIdSchema).query(async ({ ctx, input }) => {
    const [row] = await ctx.db
      .select({
        id: creatorTrip.id,
        title: creatorTrip.title,
        country: creatorTrip.country,
        region: creatorTrip.region,
        durationDays: creatorTrip.durationDays,
        budgetPerPersonCents: creatorTrip.budgetPerPersonCents,
        bestPeriod: creatorTrip.bestPeriod,
        transports: creatorTrip.transports,
        features: creatorTrip.features,
        featuresNote: creatorTrip.featuresNote,
        shortDescription: creatorTrip.shortDescription,
        priceCents: creatorTrip.priceCents,
        likeCount: creatorTrip.likeCount,
        copyCount: creatorTrip.copyCount,
        ...publicAuthor,
      })
      .from(creatorTrip)
      .innerJoin(creatorProfile, eq(creatorProfile.userId, creatorTrip.creatorId))
      .innerJoin(user, eq(user.id, creatorTrip.creatorId))
      .where(and(eq(creatorTrip.id, input.tripId), isPublicTrip))
      .limit(1);
    if (!row) return notFound(TRIP_NOT_FOUND);

    const { handle, avatarUrl, ...trip } = row;
    const media = await ctx.db
      .select({
        id: creatorTripMedia.id,
        type: creatorTripMedia.type,
        objectKey: creatorTripMedia.objectKey,
        thumbnailKey: creatorTripMedia.thumbnailKey,
        durationMs: creatorTripMedia.durationMs,
      })
      .from(creatorTripMedia)
      .where(and(eq(creatorTripMedia.tripId, trip.id), eq(creatorTripMedia.status, 'ready')))
      .orderBy(asc(creatorTripMedia.position));
    const days = await loadDays(ctx.db, trip);

    return {
      ...trip,
      creator: { handle, avatarUrl },
      stopCount: days.reduce((total, day) => total + day.stops.length, 0),
      days: lockDays(days),
      media: media.map(({ objectKey, thumbnailKey, ...m }) => ({
        ...m,
        url: mediaUrl(objectKey),
        thumbnailUrl: thumbnailKey ? mediaUrl(thumbnailKey) : null,
      })),
    };
  }),
});
