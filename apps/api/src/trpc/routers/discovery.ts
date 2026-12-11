import {
  type DiscoveryContentData,
  departureCities,
  discoverySessions,
  discoverySwipes,
  swipeReasons,
  userOnboarding,
} from '@seego/database';
import type { TRPCRouterRecord } from '@trpc/server';
import { TRPCError } from '@trpc/server';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DiscoveryItem, SwipeRecord } from '../../lib/recommendation/algorithm.js';
import { rankDestinations, recommend } from '../../lib/recommendation/algorithm.js';
import { getModelCatalogue } from '../../lib/recommendation/catalogue.js';
import {
  type PlaceKind,
  type SummaryInput,
  writeDestinationSummary,
} from '../../lib/recommendation/summary.js';
import {
  featureShare,
  MODEL_VERSION,
  playableCities,
  topTastes,
} from '../../lib/recommendation/model.js';
import {
  advance,
  cleanConstraints,
  exclusionsOf,
  stayDays,
  loadSession,
  progressOf,
  proposals,
  toCards,
  toQuiz,
  toSessionInput,
  tripPrefill,
} from '../../lib/recommendation/session.js';
import { activity, discoveryContent, swipes, trip, tripDay } from '../../lib/tables.js';
import { getAccessibleTrip, requireCallerIdentity } from '../../lib/tripAccess.js';
import type { Context } from '../context.js';
import { createTRPCRouter, publicProcedure, rateLimited } from '../init.js';
import { DEFAULT_GROUP_TRIP_TITLE } from './group.js';

/**
 * Title of a trip regenerated from swipes: "Voyage à <city>", unless the user named it.
 * A title is ours (so replaceable) when empty, the unnamed group default, or the
 * "Voyage à <destination>" we wrote last time.
 */
export function regeneratedTripTitle(
  current: { title: string | null; destination: string | null },
  city: string,
): string {
  const title = current.title?.trim();
  const isAuto =
    !title || title === DEFAULT_GROUP_TRIP_TITLE || title === `Voyage à ${current.destination}`;
  return isAuto ? `Voyage à ${city}` : title;
}

// ─── Catalog ────────────────────────────────────────────────────────────────────

/** Maps a raw data.json entry to the algorithm's DiscoveryItem shape. */
function toDiscoveryItem(row: DiscoveryContentData): DiscoveryItem {
  return {
    id: row.id,
    locationName: row.locationName,
    url: row.url,
    mainMediaUrl: row.mainMediaUrl,
    carousselUrls: row.carousselUrls,
    description: row.description,
    country: row.country,
    city: row.city,
    coordinates: row.coordinates,
    tags: row.tags,
  };
}

/**
 * Round-robin interleave so no city appears more than once in a row.
 * Items within each city bucket are shuffled to add variety across sessions.
 */
function interleaveByCityRoundRobin(items: DiscoveryItem[]): DiscoveryItem[] {
  const buckets = new Map<string, DiscoveryItem[]>();
  for (const item of items) {
    const key = item.city ?? '__unknown__';
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = [];
      buckets.set(key, bucket);
    }
    bucket.push(item);
  }
  // Shuffle within each bucket (Fisher-Yates).
  for (const bucket of buckets.values()) {
    for (let i = bucket.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bucket[i], bucket[j]] = [bucket[j], bucket[i]];
    }
  }
  // Also shuffle the city order so different cities lead each session.
  const cityOrder = [...buckets.keys()];
  for (let i = cityOrder.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cityOrder[i], cityOrder[j]] = [cityOrder[j], cityOrder[i]];
  }
  const result: DiscoveryItem[] = [];
  let remaining = true;
  while (remaining) {
    remaining = false;
    for (const city of cityOrder) {
      const bucket = buckets.get(city)!;
      if (bucket.length > 0) {
        result.push(bucket.shift()!);
        remaining = true;
      }
    }
  }
  return result;
}

/**
 * Ensures no more than `maxRun` consecutive items share the same category.
 * When a run limit is hit, the next item is picked from the nearest
 * position in the remaining pool that has a different category.
 */
function applyMaxRunByCategory(items: DiscoveryItem[], maxRun: number): DiscoveryItem[] {
  const pool = [...items];
  const result: DiscoveryItem[] = [];

  while (pool.length > 0) {
    let blockedCategory: string | null = null;
    if (result.length >= maxRun) {
      const tail = result.slice(-maxRun);
      const tailCat = tail[0].tags?.category ?? null;
      if (tailCat && tail.every((item) => (item.tags?.category ?? null) === tailCat)) {
        blockedCategory = tailCat;
      }
    }

    if (!blockedCategory) {
      result.push(pool.shift()!);
    } else {
      const idx = pool.findIndex((item) => (item.tags?.category ?? null) !== blockedCategory);
      if (idx === -1) {
        result.push(pool.shift()!);
      } else {
        result.push(...pool.splice(idx, 1));
      }
    }
  }

  return result;
}

/** How long the active catalogue stays in memory: it changes a few times a day at most. */
const CATALOG_TTL_MS = 5 * 60_000;
const catalogCache = new WeakMap<
  Context['db'],
  { loadedAt: number; items: Promise<DiscoveryItem[]> }
>();

/**
 * Active catalogue, in database order, kept in memory for a few minutes: it used to be read
 * again on every swipe. Cached per database client, so tests with their own client never share it.
 */
export function getActiveCatalog(db: Context['db']): Promise<DiscoveryItem[]> {
  const cached = catalogCache.get(db);
  if (cached && Date.now() - cached.loadedAt < CATALOG_TTL_MS) return cached.items;
  const items = db
    .select()
    .from(discoveryContent)
    .where(eq(discoveryContent.isActive, true))
    .then((rows) => rows.map(toDiscoveryItem));
  catalogCache.set(db, { loadedAt: Date.now(), items });
  // A failed read must not stay cached.
  items.catch(() => catalogCache.delete(db));
  return items;
}

/** Active catalog in feed order: cities alternated, shuffled on every call. */
export async function getCatalog(db: Context['db']): Promise<DiscoveryItem[]> {
  const catalog = await getActiveCatalog(db);
  return applyMaxRunByCategory(interleaveByCityRoundRobin(catalog), 3);
}

/** A swipe sent by the client (swipes are tracked client-side, not persisted). */
export const swipeInput = z.object({
  id: z.string(),
  liked: z.boolean(),
  viewDurationMs: z.number().int().nonnegative().nullable().default(null),
});

function buildSwipeHistory(
  swipeInputs: z.infer<typeof swipeInput>[],
  catalog: DiscoveryItem[],
): SwipeRecord[] {
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const history: SwipeRecord[] = [];
  for (const s of swipeInputs) {
    const item = byId.get(s.id);
    if (!item) continue;
    history.push({ item, liked: s.liked, viewDurationMs: s.viewDurationMs });
  }
  return history;
}

// ─── Trip from a destination ────────────────────────────────────────────────────

interface LikedPlaceRow {
  id: string;
  locationName: string | null;
  coordinates: string | null;
}

/**
 * Writes the destination into the trip (or a new draft trip), with the liked places of that city
 * as activities of day 0. One transaction: a crash midway must not leave the trip without its
 * liked places (old day 0 deleted, new one not created).
 */
async function writeDestinationTrip(
  db: Context['db'],
  {
    targetTripId,
    userId,
    city,
    likedPlaces,
  }: {
    targetTripId: string | undefined;
    userId: string;
    city: string;
    likedPlaces: LikedPlaceRow[];
  },
): Promise<{ tripId: string; activityCount: number }> {
  return db.transaction(async (tx) => {
    let tripId = targetTripId;

    if (tripId) {
      const current = await tx.query.trip.findFirst({
        where: (t, { eq }) => eq(t.id, tripId!),
        columns: { title: true, destination: true },
      });
      // Mise à jour du voyage (conserve isGroup, inviteCode et un titre choisi)
      await tx
        .update(trip)
        .set({
          title: regeneratedTripTitle(current ?? { title: null, destination: null }, city),
          destination: city,
          status: 'draft',
          updatedAt: new Date(),
        })
        .where(eq(trip.id, tripId));

      // Nettoyage de l'ancien jour 0 pour éviter les doublons
      const existingDay0 = await tx.query.tripDay.findFirst({
        where: (td, { and, eq }) => and(eq(td.tripId, tripId!), eq(td.dayIndex, 0)),
      });
      if (existingDay0) {
        // Its liked places first: they reference the day (foreign key).
        await tx.delete(activity).where(eq(activity.tripDayId, existingDay0.id));
        await tx.delete(tripDay).where(eq(tripDay.id, existingDay0.id));
      }
    } else {
      const [createdTrip] = await tx
        .insert(trip)
        .values({ userId, title: `Voyage à ${city}`, destination: city, status: 'draft' })
        .returning({ id: trip.id });
      tripId = createdTrip.id;
    }

    // A single day to hold the liked places.
    const [day] = await tx
      .insert(tripDay)
      .values({ tripId, dayIndex: 0, summary: `Lieux likés à ${city}` })
      .returning({ id: tripDay.id });

    const activityValues = likedPlaces.map((place, index) => ({
      tripDayId: day.id,
      discoveryContentId: place.id,
      title: place.locationName ?? 'Lieu',
      locationName: place.locationName,
      coordinates: place.coordinates,
      orderIndex: index,
    }));
    if (activityValues.length > 0) await tx.insert(activity).values(activityValues);

    return { tripId, activityCount: activityValues.length };
  });
}

// ─── Swipe sessions (Bayesian model) ────────────────────────────────────────────

/** Cards waiting in the client's deck, never sent twice. */
const upcomingIds = z.array(z.string().uuid()).max(10).default([]);

/** Longest stay, as in the trip form. */
const MAX_STAY_DAYS = 14;

const constraintsInput = z
  .object({
    startDate: z.iso.date().nullable(),
    endDate: z.iso.date().nullable(),
    durationDays: z.number().int().min(1).max(MAX_STAY_DAYS).nullable(),
    budgetEur: z.number().int().min(50).max(50_000).nullable(),
    departure: z.enum(departureCities).nullable(),
    /** Picked on the home page instead of letting the swipe find the destination. */
    country: z.string().min(1).max(80).nullable().default(null),
    cityId: z.number().int().positive().nullable().default(null),
  })
  .refine((c) => !c.endDate || !!c.startDate, {
    message: 'Indique aussi la date de départ.',
    path: ['startDate'],
  })
  .refine((c) => !c.startDate || !c.endDate || stayDays(c.startDate, c.endDate) >= 1, {
    message: 'La date de retour doit suivre la date de départ.',
    path: ['endDate'],
  })
  .refine((c) => !c.startDate || !c.endDate || stayDays(c.startDate, c.endDate) <= MAX_STAY_DAYS, {
    message: `Un séjour dure ${MAX_STAY_DAYS} jours au plus.`,
    path: ['endDate'],
  });

/** Same rules as the trip form (`tripFormSchema`): a whole number, no upper limit. */
const travelerAge = z.number().int().min(0);
const travelersInput = z
  .object({
    numberOfPeople: z.number().int().min(1).max(20),
    ages: z.array(travelerAge).max(20),
    intensity: z.enum(['chill', 'balanced', 'intense']),
    dietaryRestrictions: z.string().trim().max(500).default(''),
    medicalConditions: z.string().trim().max(500).default(''),
  })
  .refine((t) => t.ages.length === t.numberOfPeople, {
    message: 'Indique un âge par voyageur.',
    path: ['ages'],
  });

/** Cards of the deck, by place id (same shape as `discovery.feed`). */
async function itemsById(db: Context['db']): Promise<Map<string, DiscoveryItem>> {
  const items = await getActiveCatalog(db);
  return new Map(items.map((item) => [item.id, item]));
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const discoveryRouter = {
  /** The full active catalog of cards to swipe. */
  feed: publicProcedure.query(async ({ ctx }) => {
    return await getCatalog(ctx.db);
  }),

  /** Run the recommendation algorithm over a client-provided swipe history. */
  recommendation: publicProcedure
    .input(
      z.object({
        swipes: z.array(swipeInput),
        topN: z.number().int().min(1).max(10).default(3),
      }),
    )
    .query(async ({ ctx, input }) => {
      const catalog = await getActiveCatalog(ctx.db);
      const history = buildSwipeHistory(input.swipes, catalog);
      const result = recommend(history, catalog, input.topN);

      // Enrich each destination with display data (hero image, top ambiances,
      // and the user's liked places there) so the UI needs a single request.
      const likedItems = history.filter((s) => s.liked).map((s) => s.item);

      const destinations = result.destinations.map((dest) => {
        const cityItems = catalog.filter((i) => i.city === dest.city);
        const likedHere = likedItems.filter((i) => i.city === dest.city);

        const subcatCount = new Map<string, number>();
        for (const item of cityItems) {
          for (const sub of item.tags?.subcategory ?? []) {
            subcatCount.set(sub, (subcatCount.get(sub) ?? 0) + 1);
          }
        }
        const topSubcategories = [...subcatCount.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(([name, count]) => ({ name, count }));

        const heroItem = likedHere.at(0) ?? cityItems.at(0);

        return {
          ...dest,
          heroImage: heroItem?.mainMediaUrl ?? null,
          topSubcategories,
          likedHere: likedHere.slice(0, 8).map((i) => ({
            id: i.id,
            locationName: i.locationName,
            mainMediaUrl: i.mainMediaUrl,
            url: i.url,
          })),
        };
      });

      return { ...result, destinations };
    }),

  /**
   * Lightweight city ranking used to sort the feed after the exploration phase.
   * Returns city scores only (no enrichment), fast enough to re-run after each swipe.
   */
  rankCities: publicProcedure
    .input(z.object({ swipes: z.array(swipeInput) }))
    .query(async ({ ctx, input }) => {
      const catalog = await getActiveCatalog(ctx.db);
      const history = buildSwipeHistory(input.swipes, catalog);

      return rankDestinations(history, catalog).map(({ city, score, vetoed }) => ({
        city,
        score,
        vetoed,
      }));
    }),

  /**
   * Persist the recommended destination as a draft trip, with the user's liked
   * places in that city saved as activities. Requires a running, seeded DB.
   */
  saveTrip: publicProcedure
    .use(rateLimited('trip-write', 20))
    .input(
      z.object({
        tripId: z.string().uuid().nullish(),
        swipes: z.array(swipeInput),
        /** One of the 3 destinations shown; the best one when absent (older clients). */
        city: z.object({ city: z.string(), country: z.string() }).nullish(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = requireCallerIdentity(ctx);
      // Checked before anything is read or written: the swipes go into a trip the caller owns,
      // or a group trip they belong to (members swipe for the group too).
      const inputTrip = input.tripId ? await getAccessibleTrip(ctx, input.tripId) : null;

      const catalog = await getActiveCatalog(ctx.db);
      const history = buildSwipeHistory(input.swipes, catalog);

      // Recompute the recommendation so the saved destination matches the UI: the city the
      // user picked among the 3 shown, or the best one.
      const result = recommend(history, catalog, 3);
      const chosen = input.city;
      const top = chosen
        ? result.destinations.find((d) => d.city === chosen.city && d.country === chosen.country)
        : result.destinations.at(0);
      if (!top) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Aucune destination déterminée / pas assez de swipes.',
        });
      }

      // Resolve DB UUIDs for every swiped item in one query (used for both
      // swipe persistence and activity creation).
      const allUrls = history.map((s) => s.item.url);
      const contentRows = allUrls.length
        ? await ctx.db
            .select({
              id: discoveryContent.id,
              url: discoveryContent.url,
              locationName: discoveryContent.locationName,
              coordinates: discoveryContent.coordinates,
            })
            .from(discoveryContent)
            .where(inArray(discoveryContent.url, allUrls))
        : [];
      const rowByUrl = new Map(contentRows.map((r) => [r.url, r]));

      // 1. Persist all swipes (ON CONFLICT DO NOTHING handles replays).
      const swipeValues = history.flatMap((s) => {
        const row = rowByUrl.get(s.item.url);
        if (!row) return [];
        return [
          {
            userId,
            discoveryContentId: row.id,
            direction: (s.liked ? 'like' : 'dislike') as 'like' | 'dislike',
          },
        ];
      });
      if (swipeValues.length > 0) {
        await ctx.db.insert(swipes).values(swipeValues).onConflictDoNothing();
      }

      // 2. Create the draft trip.
      const likedInCity = history
        .filter((s) => s.liked && s.item.city === top.city)
        .map((s) => s.item);

      // Only the trip the client names (access checked above): a group trip comes through the quiz with its id.
      const { tripId, activityCount } = await writeDestinationTrip(ctx.db, {
        targetTripId: inputTrip?.trip.id,
        userId,
        city: top.city,
        likedPlaces: likedInCity.flatMap((item) => {
          const row = rowByUrl.get(item.url);
          return row ? [{ ...row, locationName: row.locationName ?? item.locationName }] : [];
        }),
      });

      return {
        tripId,
        destination: top.city,
        country: top.country,
        activityCount,
        swipesRecorded: swipeValues.length,
        unresolved: likedInCity.length - activityCount,
      };
    }),

  // ─── Swipe sessions ────────────────────────────────────────────────────────────

  /**
   * The countries and cities that can be picked before the swipe: those with places to swipe.
   * With the cost of a day there (per person, travel excluded) to warn about a budget too low.
   */
  destinations: publicProcedure.query(async ({ ctx }) => {
    const catalogue = await getModelCatalogue(ctx.db);
    const byCountry = new Map<
      string,
      { id: number; name: string; dailyCostEur: number | null }[]
    >();
    for (const city of playableCities(catalogue)) {
      const cities = byCountry.get(city.country) ?? [];
      cities.push({
        id: city.id,
        name: city.name,
        dailyCostEur: city.profile?.dailyCostEur ?? null,
      });
      byCountry.set(city.country, cities);
    }
    const byName = (a: string, b: string) => a.localeCompare(b, 'fr');
    return [...byCountry]
      .sort(([a], [b]) => byName(a, b))
      .map(([country, cities]) => ({
        country,
        cities: cities.sort((a, b) => byName(a.name, b.name)),
      }));
  }),

  /**
   * Starts a swipe session for a trip, with the constraints asked before the swipe, and returns
   * the first cards. The quiz answers of the trip, if any, give the model its head start.
   */
  start: publicProcedure
    .use(rateLimited('trip-write', 20))
    .input(
      z.object({
        tripId: z.string().uuid(),
        constraints: constraintsInput,
        /** Who travels and how: asked before the swipe since the trip form is gone from the flow. */
        travelers: travelersInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = requireCallerIdentity(ctx);
      const { trip: tripRow, isOwner } = await getAccessibleTrip(ctx, input.tripId);
      const catalogue = await getModelCatalogue(ctx.db);
      const constraints = cleanConstraints(input.constraints);

      // The destination picked on the home page must have places to swipe.
      if (constraints.country != null || constraints.cityId != null) {
        const scope = playableCities(catalogue).filter(
          (city) =>
            (constraints.cityId == null || city.id === constraints.cityId) &&
            (constraints.country == null || city.country === constraints.country),
        );
        if (scope.length === 0) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Cette destination ne fait pas partie du catalogue.',
          });
        }
        if (constraints.cityId != null) constraints.country = scope[0].country;
      }

      const [answers] = await ctx.db
        .select()
        .from(userOnboarding)
        .where(eq(userOnboarding.tripId, tripRow.id))
        .orderBy(desc(userOnboarding.createdAt))
        .limit(1);

      const [session] = await ctx.db
        .insert(discoverySessions)
        .values({
          tripId: tripRow.id,
          userId,
          constraints,
          quiz: toQuiz(answers),
          algoVersion: MODEL_VERSION,
        })
        .returning();

      // The answers fill in the trip the itinerary is built from. They are the latest the owner
      // gave (a new session after "Recommencer" may change them); other members only swipe.
      const prefill = isOwner ? tripPrefill(constraints, input.travelers, !!ctx.user) : {};
      if (isOwner) {
        if (Object.keys(prefill).length > 0) {
          await ctx.db
            .update(trip)
            .set({ ...prefill, updatedAt: new Date() })
            .where(eq(trip.id, tripRow.id));
        }
      }

      const items = await itemsById(ctx.db);
      // The answers just given (owner), else the trip's: health and ages rule places out.
      const exclusions = exclusionsOf({
        medicalConditions:
          prefill.medicalConditions !== undefined
            ? prefill.medicalConditions
            : tripRow.medicalConditions,
        ages: prefill.ages ?? tripRow.ages,
      });
      const { state, picks } = advance(catalogue, toSessionInput(session, [], exclusions), [], 3);
      return {
        sessionId: session.id,
        cards: toCards(picks, items),
        progress: progressOf(state),
        relaxed: state.relaxed,
      };
    }),

  /** Records a swipe and returns the next card, chosen with it. */
  swipe: publicProcedure
    .input(
      z.object({
        sessionId: z.string().uuid(),
        placeId: z.string().uuid(),
        liked: z.boolean(),
        /** A like the user insisted on: it weighs more in the model. Only with `liked`. */
        superLiked: z.boolean().default(false),
        viewDurationMs: z.number().int().nonnegative().max(3_600_000).nullable().default(null),
        detailOpened: z.boolean().default(false),
        reason: z.enum(swipeReasons).nullable().default(null),
        upcomingIds,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.superLiked && !input.liked) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Un super like est un like.' });
      }
      const { row, input: session, catalogue } = await loadSession(ctx, input.sessionId);
      if (row.endedAt) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cette session est terminée.' });
      }
      const place = catalogue.placeById.get(input.placeId);
      if (!place) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Ce lieu ne fait pas partie du jeu.' });
      }

      if (!session.swipes.some((swipe) => swipe.placeId === place.id)) {
        // A replayed request (network retry) finds its swipe already there and adds nothing.
        await ctx.db
          .insert(discoverySwipes)
          .values({
            sessionId: row.id,
            placeId: place.id,
            cityId: place.cityId,
            liked: input.liked,
            superLiked: input.superLiked,
            viewDurationMs: input.viewDurationMs,
            detailOpened: input.detailOpened,
            reason: input.reason,
            position: session.swipes.length,
          })
          .onConflictDoNothing();
        session.swipes.push({
          placeId: place.id,
          liked: input.liked,
          detailOpened: input.detailOpened,
          superLiked: input.superLiked,
        });
      }

      const { state, picks } = advance(catalogue, session, input.upcomingIds, 1);
      return { cards: toCards(picks, await itemsById(ctx.db)), progress: progressOf(state) };
    }),

  /**
   * "Pas cette ville": the city is never shown nor proposed again in this session. Returns
   * `count` cards to replace the ones of that city still waiting in the deck.
   */
  vetoCity: publicProcedure
    .input(
      z.object({
        sessionId: z.string().uuid(),
        cityId: z.number().int(),
        upcomingIds,
        count: z.number().int().min(0).max(3),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { row, input: session, catalogue } = await loadSession(ctx, input.sessionId);
      if (!session.vetoedCityIds.includes(input.cityId)) {
        await ctx.db
          .update(discoverySessions)
          .set({
            vetoedCityIds: sql`array_append(${discoverySessions.vetoedCityIds}, ${input.cityId})`,
          })
          .where(eq(discoverySessions.id, row.id));
        session.vetoedCityIds = [...session.vetoedCityIds, input.cityId];
      }
      const { state, picks } = advance(catalogue, session, input.upcomingIds, input.count);
      return { cards: toCards(picks, await itemsById(ctx.db)), progress: progressOf(state) };
    }),

  /** The destination found so far and 2 alternatives, each with what explains it. */
  result: publicProcedure
    .input(z.object({ sessionId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const { row, input: session, catalogue } = await loadSession(ctx, input.sessionId);
      const { state } = advance(catalogue, session, [], 0);
      const items = await itemsById(ctx.db);
      const labelOf = (feature: string) => catalogue.labels.get(feature) ?? feature.split(':')[1];
      const destinations = proposals(catalogue, session, state).map((proposal) => {
        const city = catalogue.cityById.get(proposal.cityId)!;
        const liked = proposal.likedPlaceIds.flatMap((id) => items.get(id) ?? []);
        const card = (item: DiscoveryItem) => ({
          id: item.id,
          locationName: item.locationName,
          mainMediaUrl: item.mainMediaUrl,
          url: item.url,
        });
        // Hero: the city's own photo, else the photo of its best known activity.
        const famous = [...city.places]
          .filter((place) => place.category === 'activity')
          .sort((a, b) => (b.reviews ?? 0) - (a.reviews ?? 0))
          .map((place) => items.get(place.id)?.mainMediaUrl)
          .find(Boolean);
        const cached = row.summaries[String(city.id)];
        return {
          cityId: city.id,
          city: city.name,
          country: city.country,
          probability: proposal.pBest,
          match: proposal.mean,
          tempHighC: proposal.tempHighC,
          tastes: proposal.tastes.map((taste) => ({ ...taste, label: labelOf(taste.feature) })),
          /**
           * "Pourquoi {ville}" if already written for these swipes; else null, and the app asks
           * `discovery.summary` for it.
           */
          summary: cached?.swipeCount === session.swipes.length ? cached.text : null,
          heroImage: city.photoUrl ?? famous ?? liked.at(0)?.mainMediaUrl ?? null,
          likedHere: liked.slice(0, 8).map(card),
          /** Places not swiped yet that match the tastes: fills a city liked only once or twice. */
          suggested: proposal.suggestedPlaceIds
            .flatMap((id) => items.get(id) ?? [])
            .slice(0, 4)
            .map(card),
        };
      });
      const closestCity = state.closest && catalogue.cityById.get(state.closest.cityId);
      return {
        // ok: a destination holds enough of the likes (or the city picked has its tastes known);
        // undecided: none yet, the user can keep swiping or choose among the cities proposed.
        status:
          state.likeCount === 0 || destinations.length === 0
            ? ('not_enough' as const)
            : state.confirmedCityId !== null
              ? ('ok' as const)
              : ('undecided' as const),
        /** The city closest to being confirmed and the likes it still needs there. */
        toConfirm:
          state.confirmedCityId === null && state.closest && closestCity
            ? { city: closestCity.name, missingLikes: state.closest.missingLikes }
            : null,
        month: session.constraints.month,
        relaxed: state.relaxed,
        progress: progressOf(state),
        destinations,
      };
    }),

  /**
   * "Pourquoi {ville}" of a proposed destination, written by the AI model for this user's tastes
   * and kept in the session until the next swipe. Falls back to a text built by code (not kept).
   */
  summary: publicProcedure
    .use(rateLimited('discovery-summary', 30))
    .input(z.object({ sessionId: z.string().uuid(), cityId: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const { row, input: session, catalogue } = await loadSession(ctx, input.sessionId);
      const key = String(input.cityId);
      const cached = row.summaries[key];
      const swipeCount = session.swipes.length;
      if (cached?.swipeCount === swipeCount) return { text: cached.text };

      const { state } = advance(catalogue, session, [], 0);
      const proposal = proposals(catalogue, session, state).find((p) => p.cityId === input.cityId);
      const city = proposal && catalogue.cityById.get(proposal.cityId);
      if (!proposal || !city) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Cette ville ne t’est pas proposée.' });
      }
      const items = await itemsById(ctx.db);
      const labelOf = (feature: string) => catalogue.labels.get(feature) ?? feature.split(':')[1];
      const KINDS: Record<string, PlaceKind> = {
        activity: 'activité',
        restaurant: 'restaurant',
        hotel: 'hôtel',
      };
      const placesOf = (ids: string[]) =>
        ids.flatMap((id) => {
          const name = items.get(id)?.locationName;
          const kind = KINDS[catalogue.placeById.get(id)?.category ?? ''];
          return name && kind ? [{ name, kind }] : [];
        });
      const likedPlaces = placesOf(proposal.likedPlaceIds);
      const facts: SummaryInput = {
        city: city.name,
        country: city.country,
        userTastes: topTastes(catalogue, session.swipes, state.preferences).map(({ feature }) => ({
          feature,
          label: labelOf(feature),
          share: featureShare(catalogue, city.id, feature),
        })),
        cityTastes: proposal.tastes.map((taste) => ({ ...taste, label: labelOf(taste.feature) })),
        tempHighC: proposal.tempHighC,
        month: session.constraints.month,
        likedNames: likedPlaces.map((place) => place.name),
        likedPlaces,
        suggestedPlaces: placesOf(proposal.suggestedPlaceIds),
      };
      const { text, generated } = await writeDestinationSummary(facts);
      if (generated) {
        const entry = JSON.stringify({ [key]: { swipeCount, text } });
        await ctx.db
          .update(discoverySessions)
          .set({ summaries: sql`${discoverySessions.summaries} || ${entry}::jsonb` })
          .where(eq(discoverySessions.id, row.id));
      }
      return { text };
    }),

  /**
   * Saves the city the user chose among the 3 proposed as the trip's destination, with the
   * places liked there as activities, and closes the session.
   */
  saveDestination: publicProcedure
    .use(rateLimited('trip-write', 20))
    .input(z.object({ sessionId: z.string().uuid(), cityId: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const userId = requireCallerIdentity(ctx);
      const { row, input: session, catalogue } = await loadSession(ctx, input.sessionId);
      // The session's trip must still be the caller's (or a group trip they belong to).
      const { trip: tripRow } = await getAccessibleTrip(ctx, row.tripId);
      const { state } = advance(catalogue, session, [], 0);
      const proposal = proposals(catalogue, session, state).find((p) => p.cityId === input.cityId);
      const city = proposal ? catalogue.cityById.get(proposal.cityId) : undefined;
      if (!proposal || !city) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Cette ville ne fait pas partie des destinations proposées.',
        });
      }

      const likedRows = proposal.likedPlaceIds.length
        ? await ctx.db
            .select({
              id: discoveryContent.id,
              locationName: discoveryContent.locationName,
              coordinates: discoveryContent.coordinates,
            })
            .from(discoveryContent)
            .where(inArray(discoveryContent.id, proposal.likedPlaceIds))
        : [];
      // Activities in the order the places were liked.
      const rowById = new Map(likedRows.map((r) => [r.id, r]));
      const likedPlaces = proposal.likedPlaceIds.flatMap((id) => rowById.get(id) ?? []);

      const { tripId, activityCount } = await writeDestinationTrip(ctx.db, {
        targetTripId: tripRow.id,
        userId,
        city: city.name,
        likedPlaces,
      });
      await ctx.db
        .update(discoverySessions)
        .set({ chosenCityId: city.id, endedAt: new Date() })
        .where(eq(discoverySessions.id, row.id));

      return {
        tripId,
        destination: city.name,
        country: city.country,
        activityCount,
        /** False when the user kept another city than the first proposed. */
        keptFirst: proposals(catalogue, session, state)[0]?.cityId === city.id,
      };
    }),

  // ─── Admin ─────────────────────────────────────────────────────────────────────

  /** Throws FORBIDDEN if the calling user is not an admin. */
  // async function requireAdmin(ctx: { db: SeegoDb; userId: string }) {
  //   if (ctx.userId === 'guest') {
  //     throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Non authentifié.' });
  //   }
  //   const [me] = await ctx.db.select({ role: user.role }).from(user).where(eq(user.id, ctx.userId));
  //   if (me.role !== 'admin') {
  //     throw new TRPCError({
  //       code: 'FORBIDDEN',
  //       message: 'Accès réservé aux administrateurs.',
  //     });
  //   }
  // }

  // const adminRouter = {
  //   listUsers: publicProcedure.query(async ({ ctx }) => {
  //     await requireAdmin(ctx);
  //     return ctx.db
  //       .select({
  //         id: user.id,
  //         name: user.name,
  //         email: user.email,
  //         role: user.role,
  //         banned: user.banned,
  //         banReason: user.banReason,
  //         emailVerified: user.emailVerified,
  //         createdAt: user.createdAt,
  //       })
  //       .from(user)
  //       .orderBy(user.createdAt);
  //   }),

  //   setRole: publicProcedure
  //     .input(z.object({ userId: z.string(), role: z.enum(['traveler', 'admin']) }))
  //     .mutation(async ({ ctx, input }) => {
  //       await requireAdmin(ctx);
  //       await ctx.db
  //         .update(user)
  //         .set({ role: input.role, updatedAt: new Date() })
  //         .where(eq(user.id, input.userId));
  //     }),

  // banUser: publicProcedure
  //   .input(z.object({ userId: z.string(), reason: z.string().optional() }))
  //   .mutation(async ({ ctx, input }) => {
  //     await requireAdmin(ctx);
  //     await ctx.db
  //       .update(user)
  //       .set({
  //         banned: true,
  //         banReason: input.reason ?? null,
  //         updatedAt: new Date(),
  //       })
  //       .where(eq(user.id, input.userId));
  //   }),

  // unbanUser: publicProcedure
  //   .input(z.object({ userId: z.string() }))
  //   .mutation(async ({ ctx, input }) => {
  //     await requireAdmin(ctx);
  //     await ctx.db
  //       .update(user)
  //       .set({
  //         banned: false,
  //         banReason: null,
  //         banExpires: null,
  //         updatedAt: new Date(),
  //       })
  //       .where(eq(user.id, input.userId));
  //   }),
} satisfies TRPCRouterRecord;

export const trpcRouter = createTRPCRouter({
  discovery: discoveryRouter,
  // admin: adminRouter,
});
export type TRPCRouter = typeof trpcRouter;
