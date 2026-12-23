/**
 * A transaction that records what `deleteAccount` writes (no database here): `selects` are the
 * results of its reads, in order. Every write resolves to one row, so nothing looks missing.
 */
export function recordingDb(selects: unknown[][]) {
  const writes: { op: 'update' | 'delete' | 'insert'; table: unknown; values?: unknown }[] = [];
  const queue = [...selects];
  const chain = (result: unknown): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) =>
        prop === 'then'
          ? (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve)
          : () => chain(result),
    });
  const tx = {
    execute: () => Promise.resolve(),
    select: () => chain(queue.shift() ?? []),
    selectDistinct: () => chain(queue.shift() ?? []),
    update: (table: unknown) => ({
      set: (values: unknown) => {
        writes.push({ op: 'update', table, values });
        return chain([{ id: 'row' }]);
      },
    }),
    delete: (table: unknown) => {
      writes.push({ op: 'delete', table });
      return chain([]);
    },
    insert: (table: unknown) => ({
      values: (values: unknown) => {
        writes.push({ op: 'insert', table, values });
        return chain([]);
      },
    }),
  };
  const db = { transaction: (run: (tx: unknown) => unknown) => run(tx) };
  return { db: db as never, tx: tx as never, writes };
}
