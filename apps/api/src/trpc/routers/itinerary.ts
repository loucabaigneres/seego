import type { DiscoveryTags } from '@seego/database';
import type { TRPCRouterRecord } from '@trpc/server';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, gt, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Context } from '../context.js';

import type { AveragePrice, GeoPoint, Intensity, ItinItem } from '../../lib/itinerary/planner.js';
import {
  budgetLevel,
  calcNumDays,
  centroid,
  filterByBudget,
  filterByDiet,
  geoDistItem,
  parseWkt,
  planItinerary,
  rankReplacements,
} from '../../lib/itinerary/planner.js';
import { DEFAULT_REPLACEMENT_LIMIT } from '../../lib/itinerary/constants.js';
import { activity, discoveryContent, trip, tripDay } from '../../lib/tables.js';
import { getAccessibleTrip } from '../../lib/tripAccess.js';
import { publicProcedure, rateLimited } from '../init.js';
import { exclusionsOf, ruledOutPlaceIds } from '../../lib/recommendation/session.js';
import { loadCatalog } from '../../lib/catalog.js';

/** `trip_day` rows outside the planning itself. */
const LIKED_DAY_INDEX = 0;
const ALTERNATIVE_HOTELS_DAY_INDEX = -1;

// ─── DB fetch ─────────────────────────────────────────────────────────────────

async function fetchNearbyFromDb(
  db: Context['db'],
  category: string,
  city: string,
  anchor: GeoPoint,
  limit: number,
): Promise<ItinItem[]> {
  const items = await fetchCityItems(db, category, city);
  return items.sort((a, b) => geoDistItem(a, anchor) - geoDistItem(b, anchor)).slice(0, limit);
}

/** Every active, geolocated place of one category in a city. */
async function fetchCityItems(
  db: Context['db'],
  category: string,
  city: string,
): Promise<ItinItem[]> {
  const rows = await db
    .select({
      id: discoveryContent.id,
      locationName: discoveryContent.locationName,
      title: discoveryContent.title,
      description: discoveryContent.description,
      mainMediaUrl: discoveryContent.mainMediaUrl,
      coordinates: discoveryContent.coordinates,
      url: discoveryContent.url,
      price: sql<string | null>`${discoveryContent.tags}->>'price'`,
      subcategory: sql<string[] | null>`${discoveryContent.tags}->'subcategory'`,
    })
    .from(discoveryContent)
    .where(
      and(
        sql`${discoveryContent.tags}->>'category' = ${category}`,
        eq(discoveryContent.city, city),
        isNotNull(discoveryContent.coordinates),
        eq(discoveryContent.isActive, true),
      ),
    );

  return (
    rows as Array<{
      id: string;
      locationName: string | null;
      title: string | null;
      description: string | null;
      mainMediaUrl: string | null;
      coordinates: string | null;
      url: string | null;
      price: string | null;
      subcategory: string[] | null;
    }>
  ).map((r) => {
    const coords = parseWkt(r.coordinates);
    const subcategory = Array.isArray(r.subcategory) ? r.subcategory : null;
    return {
      activityId: `db:${r.id}`,
      discoveryContentId: r.id,
      title: r.locationName ?? r.title ?? 'Lieu',
      locationName: r.locationName,
      description: r.description,
      coordinates: r.coordinates,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      mainMediaUrl: r.mainMediaUrl,
      category,
      price: r.price,
      subcategory,
      liked: false,
      budgetLevel: budgetLevel({ category, price: r.price, subcategory, url: r.url }),
    };
  });
}

/**
 * Lieux importés par l'utilisateur depuis ses inspirations (toute sa bibliothèque), pour
 * une catégorie donnée. Ils n'ont pas de coordonnées : le ranking leur applique une
 * pénalité fixe et les place après les lieux géolocalisés, mais ils restent proposables.
 */
async function fetchImportedPlaces(
  db: Context['db'],
  ownerUserId: string,
  category: string,
): Promise<ItinItem[]> {
  const rows = await db
    .select({
      id: discoveryContent.id,
      locationName: discoveryContent.locationName,
      title: discoveryContent.title,
      description: discoveryContent.description,
      mainMediaUrl: discoveryContent.mainMediaUrl,
      coordinates: discoveryContent.coordinates,
    })
    .from(discoveryContent)
    .where(
      and(
        eq(discoveryContent.ownerUserId, ownerUserId),
        sql`${discoveryContent.tags}->>'category' = ${category}`,
      ),
    );

  return rows.map((r) => {
    const coords = parseWkt(r.coordinates);
    return {
      activityId: `import:${r.id}`,
      discoveryContentId: r.id,
      title: r.locationName ?? r.title ?? 'Lieu',
      locationName: r.locationName,
      description: r.description,
      coordinates: r.coordinates,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      mainMediaUrl: r.mainMediaUrl || null,
      category,
      price: null,
      subcategory: null,
      liked: false,
      imported: true,
    };
  });
}

// ─── Planning edits ───────────────────────────────────────────────────────────

/**
 * Loads a place of the day-by-day planning, with its category.
 *
 * Scoping the lookup to this trip's planning days is what stops an arbitrary
 * activity id from being read or rewritten through another trip.
 */
async function loadPlanningActivity(db: Context['db'], tripId: string, activityId: string) {
  const [row] = await db
    .select({
      id: activity.id,
      tripDayId: activity.tripDayId,
      discoveryContentId: activity.discoveryContentId,
      title: activity.title,
      locationName: activity.locationName,
      description: activity.description,
      coordinates: activity.coordinates,
      category: sql<string | null>`${discoveryContent.tags}->>'category'`,
    })
    .from(activity)
    .innerJoin(tripDay, eq(activity.tripDayId, tripDay.id))
    .leftJoin(discoveryContent, eq(activity.discoveryContentId, discoveryContent.id))
    .where(and(eq(activity.id, activityId), eq(tripDay.tripId, tripId), gt(tripDay.dayIndex, 0)));

  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: "Ce lieu ne fait pas partie de l'itinéraire.",
    });
  }
  if (!row.category) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Ce lieu ne peut pas être remplacé.',
    });
  }
  return { ...row, category: row.category };
}

/** A day of this trip's planning (not the liked places nor the hotel alternatives). */
async function loadPlanningDay(db: Context['db'], tripId: string, dayId: string) {
  const [row] = await db
    .select({ id: tripDay.id })
    .from(tripDay)
    .where(and(eq(tripDay.id, dayId), eq(tripDay.tripId, tripId), gt(tripDay.dayIndex, 0)));
  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: "Ce jour ne fait pas partie de l'itinéraire.",
    });
  }
  return row;
}

type PlannedRow = { discoveryContentId: string | null; tripDayId: string; dayIndex: number };

/** Every place of the trip, on every day (liked places and hotel alternatives included). */
function loadPlanned(db: Context['db'], tripId: string): Promise<PlannedRow[]> {
  return db
    .select({
      discoveryContentId: activity.discoveryContentId,
      tripDayId: activity.tripDayId,
      dayIndex: tripDay.dayIndex,
    })
    .from(activity)
    .innerJoin(tripDay, eq(activity.tripDayId, tripDay.id))
    .where(eq(tripDay.tripId, tripId));
}

function contentIds(rows: PlannedRow[]): Set<string> {
  return new Set(rows.map((r) => r.discoveryContentId).filter((id): id is string => id != null));
}

/**
 * Places that can't go to `tripDayId` again: an activity already planned on any day, a
 * restaurant already planned that same day.
 */
function alreadyPlanned(planned: PlannedRow[], category: string, tripDayId: string) {
  if (category === 'activité') return contentIds(planned.filter((r) => r.dayIndex > 0));
  if (category === 'restaurant')
    return contentIds(planned.filter((r) => r.tripDayId === tripDayId));
  return new Set<string>();
}

/**
 * A place that may join this trip's planning, or `null`. A place the owner imported (their
 * library) fits whatever its city and although it is `isActive=false`; a catalog place must be
 * active and in the trip's city.
 */
async function loadUsablePlace(
  db: Context['db'],
  tripRow: typeof trip.$inferSelect,
  discoveryContentId: string,
) {
  const [content] = await db
    .select({
      id: discoveryContent.id,
      title: discoveryContent.title,
      locationName: discoveryContent.locationName,
      description: discoveryContent.description,
      coordinates: discoveryContent.coordinates,
      city: discoveryContent.city,
      isActive: discoveryContent.isActive,
      ownerUserId: discoveryContent.ownerUserId,
      category: sql<string | null>`${discoveryContent.tags}->>'category'`,
    })
    .from(discoveryContent)
    .where(eq(discoveryContent.id, discoveryContentId));

  const isImported = !!content && content.ownerUserId === tripRow.userId;
  const sameCity = content?.city?.toLowerCase() === (tripRow.destination ?? '').toLowerCase();
  if (!content || !(isImported || (content.isActive === true && sameCity))) return null;

  return {
    category: content.category,
    /** The `activity` columns copied from the place. */
    fields: {
      discoveryContentId: content.id,
      title: content.locationName ?? content.title ?? 'Lieu',
      locationName: content.locationName,
      description: content.description,
      coordinates: content.coordinates,
    },
  };
}

/**
 * Places of one category ranked around `anchor`, minus `excluded`: the user's imported places
 * first (they have no coordinates, so ranking by distance would bury them), then the catalog.
 * `suggested` marks the `alternatives`.
 */
async function rankCandidates(
  db: Context['db'],
  tripRow: typeof trip.$inferSelect,
  {
    category,
    anchor,
    fallback,
    excluded,
    alternatives,
  }: {
    category: string;
    anchor: ItinItem;
    fallback?: GeoPoint;
    excluded: Set<string>;
    alternatives: Set<string>;
  },
) {
  const [catalogPool, importedPool, ruledOut] = await Promise.all([
    fetchCityItems(db, category, tripRow.destination ?? ''),
    fetchImportedPlaces(db, tripRow.userId, category),
    ruledOutPlaceIds(db, exclusionsOf(tripRow)),
  ]);
  const importedIds = new Set(importedPool.map((i) => i.discoveryContentId));

  const opts = {
    averagePrice: (tripRow.averagePrice as AveragePrice | null) ?? null,
    interests: Array.isArray(tripRow.interests) ? (tripRow.interests as string[]) : [],
    fallback,
  };
  const prepare = (items: ItinItem[]) =>
    items
      .filter((i) => !excluded.has(i.discoveryContentId ?? ''))
      .map((i) => ({ ...i, liked: alternatives.has(i.discoveryContentId ?? '') }));

  const importedRanked = rankReplacements(anchor, prepare(importedPool), { ...opts, limit: 50 });
  const catalogItems = filterByDiet(
    prepare(catalogPool.filter((i) => !ruledOut.has(i.discoveryContentId ?? ''))),
    tripRow.dietaryRestrictions,
  );
  // The alternatives (a place the user liked) stay on offer whatever their price.
  const inBudget = new Set(
    filterByBudget(catalogItems, opts.averagePrice, {
      center:
        anchor.lat != null && anchor.lng != null
          ? { lat: anchor.lat, lng: anchor.lng }
          : (fallback ?? centroid(catalogItems, { lat: 0, lng: 0 })),
      needed: 1,
      wanted: DEFAULT_REPLACEMENT_LIMIT,
    }),
  );
  const catalogRanked = rankReplacements(
    anchor,
    catalogItems.filter((i) => i.liked || inBudget.has(i)),
    opts,
  );

  const seen = new Set<string>();
  const ranked = [...importedRanked, ...catalogRanked].filter((i) => {
    const id = i.discoveryContentId ?? i.activityId;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  return ranked.map((i) => ({
    id: i.discoveryContentId!,
    title: i.title,
    locationName: i.locationName,
    description: i.description,
    mainMediaUrl: i.mainMediaUrl,
    price: i.price,
    category: i.category,
    distanceKm: i.distanceKm,
    /** One of the `alternatives`: a hotel kept at generation time, or a liked place. */
    suggested: i.liked,
    /** Place the user imported from an inspiration (vs the catalog). */
    imported: importedIds.has(i.discoveryContentId),
  }));
}

/** Barycentre of the coordinates given, `undefined` when none parse. */
function centerOf(wkts: Array<string | null>): GeoPoint | undefined {
  const points = wkts.map(parseWkt).filter((p): p is GeoPoint => p != null);
  if (points.length === 0) return undefined;
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };
}

/** Categories a place added by hand may have: the hotel is shared by the whole stay. */
const ADDABLE_CATEGORIES = ['activité', 'restaurant'] as const;

/**
 * What `getTrip` sends about the trip itself, as an allowlist so a new column never leaks by
 * default. Leaves out who owns it (`isOwner` instead of the owner's id) and the travellers'
 * personal answers (ages, diet, medical conditions), only read back by the owner through
 * `getTripConfiguration`. The invite code stays: every member of a group trip may share it.
 */
function toTripView(tripRow: typeof trip.$inferSelect, isOwner: boolean) {
  return {
    id: tripRow.id,
    title: tripRow.title,
    destination: tripRow.destination,
    numberOfPeople: tripRow.numberOfPeople,
    intensity: tripRow.intensity,
    averagePrice: tripRow.averagePrice,
    startDate: tripRow.startDate,
    durationDays: tripRow.durationDays,
    interests: tripRow.interests,
    status: tripRow.status,
    isPremium: tripRow.isPremium,
    confirmed: tripRow.confirmed,
    createdAt: tripRow.createdAt,
    updatedAt: tripRow.updatedAt,
    isGroup: tripRow.isGroup,
    inviteCode: tripRow.inviteCode,
    inviteCodeExpiresAt: tripRow.inviteCodeExpiresAt,
    isOwner,
  };
}

// ─── Pool builder ─────────────────────────────────────────────────────────────

function buildPool(
  likedItems: ItinItem[],
  dbItems: ItinItem[],
  catalogItems: ItinItem[],
): ItinItem[] {
  const likedContentIds = new Set(likedItems.map((a) => a.discoveryContentId).filter(Boolean));
  const dbTitles = new Set(dbItems.map((a) => a.title.toLowerCase().trim()));
  return [
    ...likedItems,
    ...dbItems.filter((a) => !likedContentIds.has(a.discoveryContentId)),
    ...catalogItems.filter(
      (i) =>
        !likedContentIds.has(i.discoveryContentId) && !dbTitles.has(i.title.toLowerCase().trim()),
    ),
  ];
}

// ─── Router ───────────────────────────────────────────────────────────────────

/** A shuffled copy (Fisher-Yates). */
function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const itineraryRouter = {
  getTrip: publicProcedure
    .input(z.object({ tripId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const { trip: tripRow, isOwner } = await getAccessibleTrip(ctx, input.tripId);

      const rows = await ctx.db
        .select({
          dayId: tripDay.id,
          dayIndex: tripDay.dayIndex,
          targetDate: tripDay.targetDate,
          summary: tripDay.summary,
          activityId: activity.id,
          activityTitle: activity.title,
          activityLocationName: activity.locationName,
          activityDescription: activity.description,
          activityOrderIndex: activity.orderIndex,
          activityCoordinates: activity.coordinates,
          mainMediaUrl: discoveryContent.mainMediaUrl,
          sourceUrl: discoveryContent.url,
          bookingUrl: discoveryContent.bookingUrl,
          carousselUrls: discoveryContent.carousselUrls,
          city: discoveryContent.city,
          country: discoveryContent.country,
          tags: discoveryContent.tags,
          discoveryContentId: activity.discoveryContentId,
          dbCategory: sql<string | null>`${discoveryContent.tags}->>'category'`,
        })
        .from(tripDay)
        .leftJoin(activity, eq(activity.tripDayId, tripDay.id))
        .leftJoin(discoveryContent, eq(activity.discoveryContentId, discoveryContent.id))
        .where(eq(tripDay.tripId, input.tripId))
        .orderBy(asc(tripDay.dayIndex), asc(activity.orderIndex));

      type DayEntry = {
        id: string;
        dayIndex: number;
        targetDate: string | null;
        summary: string | null;
        activities: Array<{
          id: string;
          title: string;
          locationName: string | null;
          description: string | null;
          coordinates: string | null;
          orderIndex: number;
          mainMediaUrl: string | null;
          sourceUrl: string | null;
          // Link to open to book: the partner link when there is one, else `sourceUrl`.
          bookingUrl: string | null;
          // Detail sheet of the planning: null for a place without a catalogue entry.
          carousselUrls: string[] | null;
          city: string | null;
          country: string | null;
          tags: DiscoveryTags | null;
          discoveryContentId: string | null;
          category: string | null;
        }>;
      };

      const dayMap = new Map<string, DayEntry>();
      for (const row of rows) {
        if (!dayMap.has(row.dayId)) {
          dayMap.set(row.dayId, {
            id: row.dayId,
            dayIndex: row.dayIndex,
            targetDate: row.targetDate,
            summary: row.summary,
            activities: [],
          });
        }
        if (row.activityId) {
          dayMap.get(row.dayId)!.activities.push({
            id: row.activityId,
            title: row.activityTitle ?? '',
            locationName: row.activityLocationName,
            description: row.activityDescription,
            coordinates: row.activityCoordinates,
            orderIndex: row.activityOrderIndex ?? 0,
            mainMediaUrl: row.mainMediaUrl,
            sourceUrl: row.sourceUrl,
            bookingUrl: row.bookingUrl,
            carousselUrls: row.carousselUrls,
            city: row.city,
            country: row.country,
            tags: row.tags,
            discoveryContentId: row.discoveryContentId,
            category: row.dbCategory ?? null,
          });
        }
      }

      const days = [...dayMap.values()].sort((a, b) => a.dayIndex - b.dayIndex);
      return {
        trip: toTripView(tripRow, isOwner),
        days,
        isGenerated: days.some((d) => d.dayIndex > 0),
      };
    }),

  generateItinerary: publicProcedure
    .use(rateLimited('itinerary-generate', 10))
    .input(z.object({ tripId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      // Any member of a group trip may (re)generate it, like its owner.
      const { trip: tripRow } = await getAccessibleTrip(ctx, input.tripId);

      // Only day 0 holds the places the user actually liked while swiping. Days
      // 1..N are a previous generation and must not be mistaken for preferences.
      const [likedDay] = await ctx.db
        .select({ id: tripDay.id })
        .from(tripDay)
        .where(and(eq(tripDay.tripId, input.tripId), eq(tripDay.dayIndex, LIKED_DAY_INDEX)));

      const rawLiked = likedDay
        ? await ctx.db
            .select({
              activityId: activity.id,
              discoveryContentId: activity.discoveryContentId,
              title: activity.title,
              locationName: activity.locationName,
              description: activity.description,
              coordinates: activity.coordinates,
              mainMediaUrl: discoveryContent.mainMediaUrl,
              url: discoveryContent.url,
              ownerUserId: discoveryContent.ownerUserId,
              dbCategory: sql<string | null>`${discoveryContent.tags}->>'category'`,
              dbPrice: sql<string | null>`${discoveryContent.tags}->>'price'`,
              dbSubcategory: sql<string[] | null>`${discoveryContent.tags}->'subcategory'`,
            })
            .from(activity)
            .leftJoin(discoveryContent, eq(activity.discoveryContentId, discoveryContent.id))
            .where(eq(activity.tripDayId, likedDay.id))
        : [];

      const [catalog, ruledOut] = await Promise.all([
        // Shuffled: places that score the same are not always picked in the same order, so a
        // regenerated itinerary can change.
        loadCatalog(ctx.db).then(({ cards }) => shuffled([...cards.values()])),
        // Health answers and ages: places that do not suit a traveler are never planned.
        ruledOutPlaceIds(ctx.db, exclusionsOf(tripRow)),
      ]);
      const tripCity = tripRow.destination ?? '';

      // Single catalog pass: build catByCoords + per-category pools for this city
      const catByCoords = new Map<string, string | null>();
      const catalogByCategory = new Map<string, ItinItem[]>();
      for (const i of catalog) {
        if (i.coordinates) catByCoords.set(i.coordinates, i.tags?.category ?? null);
        if (ruledOut.has(i.id)) continue;
        const cityMatch = i.city === tripCity || i.city?.toLowerCase() === tripCity.toLowerCase();
        if (!cityMatch || !i.tags?.category) continue;
        const coords = parseWkt(i.coordinates ?? null);
        const bucket = catalogByCategory.get(i.tags.category) ?? [];
        bucket.push({
          activityId: `catalog:${i.id}`,
          // The catalog is read straight from `discovery_content`, so this is a
          // real row id — keeping it lets the UI resolve the category and media.
          discoveryContentId: i.id,
          title: i.locationName ?? 'Lieu',
          locationName: i.locationName,
          description: i.description,
          coordinates: i.coordinates ?? null,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          mainMediaUrl: i.mainMediaUrl,
          category: i.tags.category,
          price: (i.tags.price as string | undefined) ?? null,
          subcategory: i.tags.subcategory ?? null,
          liked: false,
          budgetLevel: budgetLevel({
            category: i.tags.category,
            price: (i.tags.price as string | undefined) ?? null,
            subcategory: i.tags.subcategory ?? null,
            url: i.url,
          }),
        });
        catalogByCategory.set(i.tags.category, bucket);
      }

      // A place liked before the answers ruled it out (answers changed, older session).
      const liked: ItinItem[] = rawLiked
        .filter((r) => !ruledOut.has(r.discoveryContentId ?? ''))
        .map((r) => {
          const coords = parseWkt(r.coordinates);
          const category = r.dbCategory ?? catByCoords.get(r.coordinates ?? '') ?? 'activité';
          const subcategory = Array.isArray(r.dbSubcategory) ? r.dbSubcategory : null;
          return {
            activityId: r.activityId,
            discoveryContentId: r.discoveryContentId,
            title: r.title,
            locationName: r.locationName,
            description: r.description,
            coordinates: r.coordinates,
            lat: coords?.lat ?? null,
            lng: coords?.lng ?? null,
            mainMediaUrl: r.mainMediaUrl,
            category,
            price: r.dbPrice,
            subcategory,
            liked: true,
            budgetLevel: budgetLevel({ category, price: r.dbPrice, subcategory, url: r.url }),
            imported: r.ownerUserId != null,
          };
        });

      // Compute city center from liked items, fall back to catalog
      const withCoords = liked.filter((i) => i.lat != null && i.lng != null);
      let center: GeoPoint;
      if (withCoords.length > 0) {
        center = {
          lat: withCoords.reduce((s, i) => s + i.lat!, 0) / withCoords.length,
          lng: withCoords.reduce((s, i) => s + i.lng!, 0) / withCoords.length,
        };
      } else {
        const fallbackPts = [...catalogByCategory.values()]
          .flat()
          .filter((i) => i.lat != null && i.lng != null)
          .slice(0, 20);
        if (fallbackPts.length === 0) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Aucune donnée trouvée pour la destination "${tripRow.destination}".`,
          });
        }
        center = {
          lat: fallbackPts.reduce((s, i) => s + i.lat!, 0) / fallbackPts.length,
          lng: fallbackPts.reduce((s, i) => s + i.lng!, 0) / fallbackPts.length,
        };
      }

      for (const pool of catalogByCategory.values()) {
        pool.sort((a, b) => geoDistItem(a, center) - geoDistItem(b, center));
      }

      const likedByCategory = (cat: string) => liked.filter((i) => i.category === cat);
      const numDays = calcNumDays(tripRow.durationDays);

      const [dbActivities, dbHotels, dbRestaurants] = await Promise.all([
        fetchNearbyFromDb(ctx.db, 'activité', tripCity, center, 100),
        // The planner keeps one hotel and offers a few alternatives, so a
        // handful of candidates is enough regardless of the trip length.
        fetchNearbyFromDb(ctx.db, 'hotel', tripCity, center, 20),
        fetchNearbyFromDb(ctx.db, 'restaurant', tripCity, center, 40),
      ]);

      const allActivities = buildPool(
        likedByCategory('activité'),
        dbActivities,
        catalogByCategory.get('activité') ?? [],
      );
      const allHotels = buildPool(
        likedByCategory('hotel'),
        dbHotels,
        catalogByCategory.get('hotel') ?? [],
      );
      const allRestaurants = buildPool(
        likedByCategory('restaurant'),
        dbRestaurants,
        catalogByCategory.get('restaurant') ?? [],
      );

      const { days: dayPlans, alternativeHotels } = planItinerary({
        numDays,
        intensity: (tripRow.intensity as Intensity | null) ?? null,
        averagePrice: (tripRow.averagePrice as AveragePrice | null) ?? null,
        interests: Array.isArray(tripRow.interests) ? (tripRow.interests as string[]) : [],
        dietaryRestrictions: tripRow.dietaryRestrictions,
        center,
        hotels: allHotels,
        activities: allActivities,
        restaurants: allRestaurants,
      });

      // Persist — replace the planning, keep the liked-places bucket (day 0).
      const startDate = tripRow.startDate ? new Date(tripRow.startDate) : null;
      const dayRows = [
        ...(alternativeHotels.length > 0
          ? [
              {
                dayIndex: ALTERNATIVE_HOTELS_DAY_INDEX,
                summary: 'Hôtels alternatifs',
                targetDate: null as string | null,
                plan: alternativeHotels,
              },
            ]
          : []),
        ...dayPlans.map((plan, i) => {
          let targetDate: string | null = null;
          if (startDate) {
            const d = new Date(startDate);
            d.setDate(d.getDate() + i);
            targetDate = d.toISOString().split('T')[0]!;
          }
          return { dayIndex: i + 1, summary: `Jour ${i + 1}`, targetDate, plan };
        }),
      ];

      await ctx.db.transaction(async (tx) => {
        const staleDays = await tx
          .select({ id: tripDay.id })
          .from(tripDay)
          .where(and(eq(tripDay.tripId, input.tripId), ne(tripDay.dayIndex, LIKED_DAY_INDEX)));
        const staleIds = staleDays.map((d) => d.id);

        if (staleIds.length > 0) {
          await tx.delete(activity).where(inArray(activity.tripDayId, staleIds));
          await tx.delete(tripDay).where(inArray(tripDay.id, staleIds));
        }

        const inserted = await tx
          .insert(tripDay)
          .values(
            dayRows.map(({ dayIndex, summary, targetDate }) => ({
              tripId: input.tripId,
              dayIndex,
              summary,
              targetDate,
            })),
          )
          .returning({ id: tripDay.id, dayIndex: tripDay.dayIndex });

        const dayIdByIndex = new Map(inserted.map((d) => [d.dayIndex, d.id]));
        const activityRows = dayRows.flatMap(({ dayIndex, plan }) =>
          plan.map((item, j) => ({
            tripDayId: dayIdByIndex.get(dayIndex)!,
            discoveryContentId: item.discoveryContentId ?? undefined,
            title: item.title,
            locationName: item.locationName,
            description: item.description ?? undefined,
            coordinates: item.coordinates ?? undefined,
            orderIndex: j,
          })),
        );

        if (activityRows.length > 0) await tx.insert(activity).values(activityRows);
      });

      await ctx.db
        .update(trip)
        .set({
          status: 'finalized',
          updatedAt: new Date(),
        })
        .where(eq(trip.id, input.tripId));

      return { tripId: input.tripId, numDays: dayPlans.length };
    }),

  /**
   * Proposes places that could replace one of the planning, best first.
   *
   * Candidates share the replaced place's category and city. Activities already
   * planned on any day, and restaurants already planned that same day, are left
   * out; the hotel alternatives kept at generation time come first.
   */
  getReplacementCandidates: publicProcedure
    .input(z.object({ tripId: z.string().uuid(), activityId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const { trip: tripRow } = await getAccessibleTrip(ctx, input.tripId);
      const current = await loadPlanningActivity(ctx.db, input.tripId, input.activityId);
      const planned = await loadPlanned(ctx.db, input.tripId);

      const coords = parseWkt(current.coordinates);
      const anchor: ItinItem = {
        activityId: current.id,
        discoveryContentId: current.discoveryContentId,
        title: current.title,
        locationName: current.locationName,
        description: current.description,
        coordinates: current.coordinates,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        mainMediaUrl: null,
        category: current.category,
        price: null,
        subcategory: null,
        liked: false,
      };

      return rankCandidates(ctx.db, tripRow, {
        category: current.category,
        anchor,
        excluded: alreadyPlanned(planned, current.category, current.tripDayId),
        alternatives:
          current.category === 'hotel'
            ? contentIds(planned.filter((r) => r.dayIndex === ALTERNATIVE_HOTELS_DAY_INDEX))
            : new Set(),
      });
    }),

  /**
   * Proposes places to add at the end of one day of the planning, best first.
   *
   * Same pool and exclusions as a replacement, ranked around the day's places; the places
   * the user liked come first.
   */
  getAddCandidates: publicProcedure
    .input(
      z.object({
        tripId: z.string().uuid(),
        dayId: z.string().uuid(),
        category: z.enum(ADDABLE_CATEGORIES),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { trip: tripRow } = await getAccessibleTrip(ctx, input.tripId);
      const day = await loadPlanningDay(ctx.db, input.tripId, input.dayId);
      const [planned, dayPlaces] = await Promise.all([
        loadPlanned(ctx.db, input.tripId),
        ctx.db
          .select({ coordinates: activity.coordinates })
          .from(activity)
          .where(eq(activity.tripDayId, day.id)),
      ]);

      // No place of its own: ranked around the day's places (`fallback`).
      const anchor: ItinItem = {
        activityId: 'new',
        discoveryContentId: null,
        title: '',
        locationName: null,
        description: null,
        coordinates: null,
        lat: null,
        lng: null,
        mainMediaUrl: null,
        category: input.category,
        price: null,
        subcategory: null,
        liked: false,
      };

      return rankCandidates(ctx.db, tripRow, {
        category: input.category,
        anchor,
        fallback: centerOf(dayPlaces.map((p) => p.coordinates)),
        excluded: alreadyPlanned(planned, input.category, day.id),
        alternatives: contentIds(planned.filter((r) => r.dayIndex === LIKED_DAY_INDEX)),
      });
    }),

  /** Adds a place (activity or restaurant) at the end of one day of the planning. */
  addActivity: publicProcedure
    .input(
      z.object({
        tripId: z.string().uuid(),
        dayId: z.string().uuid(),
        discoveryContentId: z.string().uuid(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      // Any member of a group trip may edit the planning, like its owner.
      const { trip: tripRow } = await getAccessibleTrip(ctx, input.tripId);
      const day = await loadPlanningDay(ctx.db, input.tripId, input.dayId);
      const place = await loadUsablePlace(ctx.db, tripRow, input.discoveryContentId);

      if (
        !place ||
        !ADDABLE_CATEGORIES.includes(place.category as (typeof ADDABLE_CATEGORIES)[number])
      ) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Ce lieu ne peut pas être ajouté à ton itinéraire.',
        });
      }

      const planned = await loadPlanned(ctx.db, input.tripId);
      if (alreadyPlanned(planned, place.category!, day.id).has(input.discoveryContentId)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Ce lieu est déjà dans ton itinéraire.',
        });
      }

      const [last] = await ctx.db
        .select({ orderIndex: sql<number | null>`max(${activity.orderIndex})` })
        .from(activity)
        .where(eq(activity.tripDayId, day.id));

      await ctx.db
        .insert(activity)
        .values({ ...place.fields, tripDayId: day.id, orderIndex: (last?.orderIndex ?? -1) + 1 });

      return { tripId: input.tripId, title: place.fields.title };
    }),

  /**
   * Replaces one place of the planning with a place of the same category.
   *
   * The hotel is shared by the whole stay, so replacing it rewrites every day.
   * When the new hotel was one of the alternatives, the outgoing hotel takes its
   * slot there, so the choice stays reversible.
   */
  replaceActivity: publicProcedure
    .input(
      z.object({
        tripId: z.string().uuid(),
        activityId: z.string().uuid(),
        discoveryContentId: z.string().uuid(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { trip: tripRow } = await getAccessibleTrip(ctx, input.tripId);
      const current = await loadPlanningActivity(ctx.db, input.tripId, input.activityId);
      const place = await loadUsablePlace(ctx.db, tripRow, input.discoveryContentId);

      if (!place || place.category !== current.category) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Ce lieu ne peut pas remplacer celui de ton itinéraire.',
        });
      }

      const incoming = place.fields;

      if (current.category !== 'hotel') {
        await ctx.db.update(activity).set(incoming).where(eq(activity.id, current.id));
        return { tripId: input.tripId, title: incoming.title };
      }

      const outgoing = {
        discoveryContentId: current.discoveryContentId,
        title: current.title,
        locationName: current.locationName,
        description: current.description,
        coordinates: current.coordinates,
      };

      const days = await ctx.db
        .select({ id: tripDay.id, dayIndex: tripDay.dayIndex })
        .from(tripDay)
        .where(eq(tripDay.tripId, input.tripId));
      const planningDayIds = days.filter((d) => d.dayIndex > 0).map((d) => d.id);
      const alternativesDayId = days.find((d) => d.dayIndex === ALTERNATIVE_HOTELS_DAY_INDEX)?.id;

      const hotelRows = await ctx.db
        .select({ id: activity.id })
        .from(activity)
        .leftJoin(discoveryContent, eq(activity.discoveryContentId, discoveryContent.id))
        .where(
          and(
            inArray(activity.tripDayId, planningDayIds),
            sql`${discoveryContent.tags}->>'category' = 'hotel'`,
          ),
        );

      await ctx.db.transaction(async (tx) => {
        await tx
          .update(activity)
          .set(incoming)
          .where(
            inArray(
              activity.id,
              hotelRows.map((h) => h.id),
            ),
          );
        if (alternativesDayId) {
          await tx
            .update(activity)
            .set(outgoing)
            .where(
              and(
                eq(activity.tripDayId, alternativesDayId),
                eq(activity.discoveryContentId, incoming.discoveryContentId),
              ),
            );
        }
      });

      return { tripId: input.tripId, title: incoming.title };
    }),

  /**
   * Saves a manual edit of the planning: places removed, moved to another day
   * or reordered.
   *
   * The client sends the full target state of every planning day. Places that
   * no longer appear anywhere are deleted; the others get their day and order.
   */
  updatePlanning: publicProcedure
    .input(
      z.object({
        tripId: z.string().uuid(),
        days: z.array(
          z.object({
            dayId: z.string().uuid(),
            activityIds: z.array(z.string().uuid()),
          }),
        ),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      // Any member of a group trip may edit the planning, like its owner.
      await getAccessibleTrip(ctx, input.tripId);

      const planningDays = await ctx.db
        .select({ id: tripDay.id })
        .from(tripDay)
        .where(and(eq(tripDay.tripId, input.tripId), gt(tripDay.dayIndex, 0)));
      const planningDayIds = new Set(planningDays.map((d) => d.id));

      const sentDayIds = new Set(input.days.map((d) => d.dayId));
      if (
        planningDayIds.size === 0 ||
        sentDayIds.size !== input.days.length ||
        sentDayIds.size !== planningDayIds.size ||
        [...sentDayIds].some((id) => !planningDayIds.has(id))
      ) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Les jours envoyés ne correspondent pas à cet itinéraire.',
        });
      }

      const existing = await ctx.db
        .select({ id: activity.id })
        .from(activity)
        .where(inArray(activity.tripDayId, [...planningDayIds]));
      const existingIds = new Set(existing.map((a) => a.id));

      const kept = input.days.flatMap((d) => d.activityIds);
      const keptIds = new Set(kept);
      if (keptIds.size !== kept.length || kept.some((id) => !existingIds.has(id))) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: "Certains lieux envoyés ne font pas partie de l'itinéraire.",
        });
      }

      const removed = [...existingIds].filter((id) => !keptIds.has(id));

      await ctx.db.transaction(async (tx) => {
        if (removed.length > 0) await tx.delete(activity).where(inArray(activity.id, removed));
        for (const day of input.days) {
          for (const [orderIndex, id] of day.activityIds.entries()) {
            await tx
              .update(activity)
              .set({ tripDayId: day.dayId, orderIndex })
              .where(eq(activity.id, id));
          }
        }
      });

      return { tripId: input.tripId, removed: removed.length };
    }),
} satisfies TRPCRouterRecord;
