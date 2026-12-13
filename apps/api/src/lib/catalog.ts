import { eq, sql } from 'drizzle-orm';
import type { DiscoveryItem, DiscoveryTags } from './recommendation/algorithm.js';
import type { db } from './db.js';
import { discoveryContent } from './tables.js';

type Database = typeof db;

/**
 * How long the catalog stays in memory. It only changes when the team imports places, outside the
 * API: `refreshCatalog` (the admin's "Catalogue" page) shows an import right away.
 */
export const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * The only `tags` the app reads. The raw scraped `hotel` and `activity` objects stay in the
 * database: they are two thirds of the catalog's weight, and Supabase bills every byte read.
 */
const catalogTags = sql<DiscoveryTags>`jsonb_strip_nulls(jsonb_build_object(
  'category', ${discoveryContent.tags}->'category',
  'subcategory', ${discoveryContent.tags}->'subcategory',
  'price', ${discoveryContent.tags}->'price'
))`;

function readCatalog(database: Database): Promise<DiscoveryItem[]> {
  return database
    .select({
      id: discoveryContent.id,
      locationName: discoveryContent.locationName,
      url: discoveryContent.url,
      mainMediaUrl: discoveryContent.mainMediaUrl,
      carousselUrls: discoveryContent.carousselUrls,
      description: discoveryContent.description,
      country: discoveryContent.country,
      city: discoveryContent.city,
      coordinates: discoveryContent.coordinates,
      tags: catalogTags,
    })
    .from(discoveryContent)
    .where(eq(discoveryContent.isActive, true))
    .execute();
}

/** Per database client, so that tests with their own client never share it. */
const cache = new WeakMap<
  Database,
  { loadedAt: number; items: Promise<readonly DiscoveryItem[]> }
>();

/**
 * The active catalog, read from the database at most once per `CATALOG_TTL_MS`. The array is shared
 * between requests: copy it before reordering it. Concurrent calls wait for the same read.
 */
export function loadCatalog(database: Database): Promise<readonly DiscoveryItem[]> {
  const cached = cache.get(database);
  if (cached && Date.now() - cached.loadedAt < CATALOG_TTL_MS) return cached.items;

  const items = readCatalog(database);
  cache.set(database, { loadedAt: Date.now(), items });
  // A failed read must not stay cached for a day, but a newer one that replaced it must.
  items.catch(() => {
    if (cache.get(database)?.items === items) cache.delete(database);
  });
  return items;
}

/**
 * Reads the catalog again now, whatever the age of the cache, and restarts its `CATALOG_TTL_MS`.
 * The current catalog keeps being served meanwhile, and stays if the read fails.
 */
export async function refreshCatalog(database: Database): Promise<CatalogStatus> {
  const loadedAt = Date.now();
  const items = await readCatalog(database);
  cache.set(database, { loadedAt, items: Promise.resolve(items) });
  return { loadedAt: new Date(loadedAt), places: items.length };
}

export interface CatalogStatus {
  loadedAt: Date;
  places: number;
}

/** What is in memory, without reading the database: null when the next visitor will load it. */
export async function catalogStatus(database: Database): Promise<CatalogStatus | null> {
  const cached = cache.get(database);
  if (!cached || Date.now() - cached.loadedAt >= CATALOG_TTL_MS) return null;
  const items = await cached.items.catch(() => null);
  return items && { loadedAt: new Date(cached.loadedAt), places: items.length };
}
