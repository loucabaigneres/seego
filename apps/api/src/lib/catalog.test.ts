import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOG_TTL_MS, catalogStatus, loadCatalog, refreshCatalog } from './catalog.js';

type Database = Parameters<typeof loadCatalog>[0];

/** A db whose catalog read answers with `read`, and the columns it was asked for. */
function makeDb(read: () => Promise<unknown[]>) {
  const execute = vi.fn(read);
  const select = vi.fn((columns: Record<string, unknown>) => {
    void columns;
    return { from: () => ({ where: () => ({ execute }) }) };
  });
  return { db: { select } as unknown as Database, execute, select };
}

describe('loadCatalog', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the database once for many calls, concurrent ones included', async () => {
    const { db, execute } = makeDb(async () => [{ id: 'a' }]);
    await Promise.all([loadCatalog(db), loadCatalog(db)]);
    for (let swipe = 0; swipe < 40; swipe++) await loadCatalog(db);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('reads it again once the cache has expired', async () => {
    const { db, execute } = makeDb(async () => [{ id: 'a' }]);
    await loadCatalog(db);
    vi.advanceTimersByTime(CATALOG_TTL_MS - 1);
    await loadCatalog(db);
    expect(execute).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await loadCatalog(db);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failed read', async () => {
    const { db, execute } = makeDb(async () => [{ id: 'a' }]);
    execute.mockRejectedValueOnce(new Error('connection lost'));
    await expect(loadCatalog(db)).rejects.toThrow('connection lost');
    await expect(loadCatalog(db)).resolves.toEqual([{ id: 'a' }]);
  });

  it('never selects the raw `tags` column', async () => {
    const { db, select } = makeDb(async () => []);
    await loadCatalog(db);
    const { discoveryContent } = await import('./tables.js');
    expect(Object.values(select.mock.calls[0][0])).not.toContain(discoveryContent.tags);
  });
});

describe('refreshCatalog', () => {
  it('replaces the cached catalog once, then the cache serves the new one', async () => {
    const { db, execute } = makeDb(async () => [{ id: 'old' }]);
    await loadCatalog(db);
    execute.mockResolvedValue([{ id: 'old' }, { id: 'new' }]);

    await expect(refreshCatalog(db)).resolves.toMatchObject({ places: 2 });
    await expect(loadCatalog(db)).resolves.toEqual([{ id: 'old' }, { id: 'new' }]);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('keeps the current catalog when the read fails', async () => {
    const { db, execute } = makeDb(async () => [{ id: 'old' }]);
    await loadCatalog(db);
    execute.mockRejectedValueOnce(new Error('connection lost'));

    await expect(refreshCatalog(db)).rejects.toThrow('connection lost');
    await expect(loadCatalog(db)).resolves.toEqual([{ id: 'old' }]);
    expect(execute).toHaveBeenCalledTimes(2);
  });
});

describe('catalogStatus', () => {
  it('tells what is in memory without ever reading the database', async () => {
    const { db, execute } = makeDb(async () => [{ id: 'a' }]);
    await expect(catalogStatus(db)).resolves.toBeNull();
    expect(execute).not.toHaveBeenCalled();

    await loadCatalog(db);
    await expect(catalogStatus(db)).resolves.toMatchObject({ places: 1 });
    expect(execute).toHaveBeenCalledTimes(1);
  });
});
