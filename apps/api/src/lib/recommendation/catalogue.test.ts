import { schema } from '@seego/database';
import { describe, expect, it, vi } from 'vitest';
import { readModelCatalogue } from './catalogue.js';

type Database = Parameters<typeof readModelCatalogue>[0];

/** An empty database that records the columns each query asked for. */
function makeDb() {
  const select = vi.fn((columns?: Record<string, unknown>) => {
    void columns;
    return {
      from: () => Object.assign(Promise.resolve([]), { where: () => Promise.resolve([]) }),
    };
  });
  return { db: { select } as unknown as Database, select };
}

describe('readModelCatalogue', () => {
  it('never selects the raw `tags` column, the heaviest of the catalogue', async () => {
    const { db, select } = makeDb();
    await readModelCatalogue(db);

    const columns = select.mock.calls.flatMap(([asked]) => Object.values(asked ?? {}));
    expect(columns).not.toContain(schema.discoveryContent.tags);
  });
});
