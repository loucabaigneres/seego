import { and, countDistinct, count, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import type { db as appDb } from '../db.js';
import { cities, places, swipes } from '../tables.js';
import type { RankedPlace, WrappedData } from './blocks.js';

/**
 * Figures the newsletters are built from, read from the swipes of every app user (guests
 * included). Only places of the global catalogue count: places imported by a user are theirs.
 */

type Database = typeof appDb;

export type Period = { from: Date; to: Date };

/** The 7 days before `now`. */
export function lastWeek(now = new Date()): Period {
  return { from: new Date(now.getTime() - 7 * 24 * 3600 * 1000), to: now };
}

export function yearPeriod(year: number): Period {
  return { from: new Date(Date.UTC(year, 0, 1)), to: new Date(Date.UTC(year + 1, 0, 1)) };
}

const inPeriod = (period: Period) =>
  and(gte(swipes.createdAt, period.from), lt(swipes.createdAt, period.to));

/** Most liked catalogue places over the period. */
export async function topLikedPlaces(
  db: Database,
  period: Period,
  limit = 5,
): Promise<RankedPlace[]> {
  const likes = count(swipes.id);
  const rows = await db
    .select({
      name: places.name,
      city: cities.name,
      country: cities.country,
      photo: places.mainPhoto,
      description: places.shortDescription,
      likes,
    })
    .from(swipes)
    .innerJoin(places, eq(places.id, swipes.discoveryContentId))
    .leftJoin(cities, eq(cities.id, places.cityId))
    .where(and(eq(swipes.direction, 'like'), isNull(places.ownerUserId), inPeriod(period)))
    .groupBy(places.id, cities.id)
    .orderBy(desc(likes), places.name)
    .limit(limit);
  return rows.map((row) => ({ ...row, likes: Number(row.likes) }));
}

async function topCities(db: Database, period: Period, limit: number) {
  const likes = count(swipes.id);
  const rows = await db
    .select({ name: cities.name, country: cities.country, likes })
    .from(swipes)
    .innerJoin(places, eq(places.id, swipes.discoveryContentId))
    .innerJoin(cities, eq(cities.id, places.cityId))
    .where(and(eq(swipes.direction, 'like'), isNull(places.ownerUserId), inPeriod(period)))
    .groupBy(cities.id)
    .orderBy(desc(likes), cities.name)
    .limit(limit);
  return rows.map((row) => ({ ...row, likes: Number(row.likes) }));
}

async function totals(db: Database, period: Period) {
  const [row] = await db
    .select({
      swipes: count(swipes.id),
      likes: sql<number>`count(*) filter (where ${swipes.direction} = 'like')`,
      travelers: countDistinct(swipes.userId),
    })
    .from(swipes)
    .where(inPeriod(period));
  return {
    swipes: Number(row?.swipes ?? 0),
    likes: Number(row?.likes ?? 0),
    travelers: Number(row?.travelers ?? 0),
  };
}

export type FigureSuggestion = { value: string; label: string };

/** Ready-made "chiffre de la semaine": the admin picks one or writes their own. */
export async function weeklyFigures(db: Database, period: Period): Promise<FigureSuggestion[]> {
  const [t, [city]] = await Promise.all([totals(db, period), topCities(db, period, 1)]);
  const suggestions: FigureSuggestion[] = [
    { value: t.swipes.toLocaleString('fr-FR'), label: 'lieux swipés cette semaine sur Seego.' },
    { value: t.likes.toLocaleString('fr-FR'), label: 'coups de cœur donnés cette semaine.' },
    { value: t.travelers.toLocaleString('fr-FR'), label: 'voyageurs ont swipé cette semaine.' },
  ];
  if (t.swipes > 0) {
    suggestions.push({
      value: `${Math.round((t.likes / t.swipes) * 100)} %`,
      label: 'des lieux proposés cette semaine ont reçu un like.',
    });
  }
  if (city) {
    suggestions.push({
      value: city.likes.toLocaleString('fr-FR'),
      label: `likes pour ${city.name} cette semaine : la ville la plus aimée de la communauté.`,
    });
  }
  return suggestions;
}

/** Everything the yearly recap shows. */
export async function wrapped(db: Database, year: number): Promise<WrappedData> {
  const period = yearPeriod(year);
  const [t, topPlaces, cityRows] = await Promise.all([
    totals(db, period),
    topLikedPlaces(db, period, 5),
    topCities(db, period, 3),
  ]);
  return { year, ...t, places: topPlaces, cities: cityRows };
}
