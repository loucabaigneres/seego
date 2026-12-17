import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOG_TTL_MS, catalogStatus, loadCatalog, refreshCatalog } from './catalog.js';

vi.mock('./recommendation/catalogue.js', () => ({
  readModelCatalogue: (database: { read: () => Promise<unknown> }) => database.read(),
}));

type Database = Parameters<typeof loadCatalog>[0];

/** A catalogue holding these places, as far as the cache looks into it. */
const catalogueOf = (...ids: string[]) => ({ cards: new Map(ids.map((id) => [id, { id }])) });

/** A db whose catalogue read answers with `read`. */
function makeDb(read: () => Promise<unknown>) {
  const execute = vi.fn(read);
  return { db: { read: execute } as unknown as Database, execute };
}

describe('loadCatalog', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the database once for many calls, concurrent ones included', async () => {
    const { db, execute } = makeDb(async () => catalogueOf('a'));
    await Promise.all([loadCatalog(db), loadCatalog(db)]);
    for (let swipe = 0; swipe < 40; swipe++) await loadCatalog(db);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('reads it again once the cache has expired', async () => {
    const { db, execute } = makeDb(async () => catalogueOf('a'));
    await loadCatalog(db);
    vi.advanceTimersByTime(CATALOG_TTL_MS - 1);
    await loadCatalog(db);
    expect(execute).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await loadCatalog(db);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failed read', async () => {
    const { db, execute } = makeDb(async () => catalogueOf('a'));
    execute.mockRejectedValueOnce(new Error('connection lost'));
    await expect(loadCatalog(db)).rejects.toThrow('connection lost');
    await expect(loadCatalog(db)).resolves.toEqual(catalogueOf('a'));
  });
});

describe('refreshCatalog', () => {
  it('replaces the cached catalog once, then the cache serves the new one', async () => {
    const { db, execute } = makeDb(async () => catalogueOf('old'));
    await loadCatalog(db);
    execute.mockResolvedValue(catalogueOf('old', 'new'));

    await expect(refreshCatalog(db)).resolves.toMatchObject({ places: 2 });
    await expect(loadCatalog(db)).resolves.toEqual(catalogueOf('old', 'new'));
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('keeps the current catalog when the read fails', async () => {
    const { db, execute } = makeDb(async () => catalogueOf('old'));
    await loadCatalog(db);
    execute.mockRejectedValueOnce(new Error('connection lost'));

    await expect(refreshCatalog(db)).rejects.toThrow('connection lost');
    await expect(loadCatalog(db)).resolves.toEqual(catalogueOf('old'));
    expect(execute).toHaveBeenCalledTimes(2);
  });
});

describe('catalogStatus', () => {
  it('tells what is in memory without ever reading the database', async () => {
    const { db, execute } = makeDb(async () => catalogueOf('a'));
    await expect(catalogStatus(db)).resolves.toBeNull();
    expect(execute).not.toHaveBeenCalled();

    await loadCatalog(db);
    await expect(catalogStatus(db)).resolves.toMatchObject({ places: 1 });
    expect(execute).toHaveBeenCalledTimes(1);
  });
});
