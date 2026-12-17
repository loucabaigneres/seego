import type { db } from './db.js';
import { type ModelCatalogue, readModelCatalogue } from './recommendation/catalogue.js';

type Database = typeof db;

/**
 * How long the catalog stays in memory. It only changes when the team imports places or edits city
 * profiles, outside the API: `refreshCatalog` (the admin's "Catalogue" page) shows an import right away.
 */
export const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;

/** Per database client, so that tests with their own client never share it. */
const cache = new WeakMap<Database, { loadedAt: number; catalogue: Promise<ModelCatalogue> }>();

/**
 * The active catalog (the model's and its cards), read from the database at most once per
 * `CATALOG_TTL_MS`. The only cache of the catalog: the swipe, the result and the itinerary all
 * read this one load. It is shared between requests: copy a list before reordering it.
 * Concurrent calls wait for the same read.
 */
export function loadCatalog(database: Database): Promise<ModelCatalogue> {
  const cached = cache.get(database);
  if (cached && Date.now() - cached.loadedAt < CATALOG_TTL_MS) return cached.catalogue;

  const catalogue = readModelCatalogue(database);
  cache.set(database, { loadedAt: Date.now(), catalogue });
  // A failed read must not stay cached for a day, but a newer one that replaced it must.
  catalogue.catch(() => {
    if (cache.get(database)?.catalogue === catalogue) cache.delete(database);
  });
  return catalogue;
}

/**
 * Reads the catalog again now, whatever the age of the cache, and restarts its `CATALOG_TTL_MS`.
 * The current catalog keeps being served meanwhile, and stays if the read fails.
 */
export async function refreshCatalog(database: Database): Promise<CatalogStatus> {
  const loadedAt = Date.now();
  const catalogue = await readModelCatalogue(database);
  cache.set(database, { loadedAt, catalogue: Promise.resolve(catalogue) });
  return { loadedAt: new Date(loadedAt), places: catalogue.cards.size };
}

export interface CatalogStatus {
  loadedAt: Date;
  places: number;
}

/** What is in memory, without reading the database: null when the next visitor will load it. */
export async function catalogStatus(database: Database): Promise<CatalogStatus | null> {
  const cached = cache.get(database);
  if (!cached || Date.now() - cached.loadedAt >= CATALOG_TTL_MS) return null;
  const catalogue = await cached.catalogue.catch(() => null);
  return catalogue && { loadedAt: new Date(cached.loadedAt), places: catalogue.cards.size };
}
