import { schema } from '@seego/database';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_DELETED_REASON, anonymizedUser } from './anonymize.js';
import { deleteAccount, isSessionFresh } from './deleteAccount.js';
import { planOwnedTrips } from './trips.js';

describe('isSessionFresh', () => {
  const now = Date.UTC(2026, 0, 10, 12);
  it('accepts a session opened less than 24 h ago', () => {
    expect(isSessionFresh(new Date(now - 23 * 3600 * 1000), now)).toBe(true);
  });
  it('refuses an older one', () => {
    expect(isSessionFresh(new Date(now - 25 * 3600 * 1000), now)).toBe(false);
  });
});

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

describe('planOwnedTrips', () => {
  it('soft-deletes trips nobody else is in', () => {
    expect(planOwnedTrips([{ id: 'solo' }], [])).toEqual({ transfers: [], deletions: ['solo'] });
  });

  it('hands a group trip to the member who joined first', () => {
    const plan = planOwnedTrips(
      [{ id: 'group' }],
      [
        { tripId: 'group', userId: 'late', joinedAt: day(5) },
        { tripId: 'group', userId: 'early', joinedAt: day(2) },
      ],
    );
    expect(plan).toEqual({ transfers: [{ tripId: 'group', newOwnerId: 'early' }], deletions: [] });
  });

  it('decides trip by trip, ignoring members of other trips', () => {
    const plan = planOwnedTrips(
      [{ id: 'solo' }, { id: 'group' }],
      [{ tripId: 'group', userId: 'friend', joinedAt: day(1) }],
    );
    expect(plan).toEqual({
      transfers: [{ tripId: 'group', newOwnerId: 'friend' }],
      deletions: ['solo'],
    });
  });
});

describe('anonymizedUser', () => {
  it('keeps nothing that identifies the person and blocks the account', () => {
    const now = new Date(Date.UTC(2026, 11, 11));
    expect(anonymizedUser('abc123', now)).toEqual({
      name: 'Utilisateur supprimé',
      email: 'deleted-abc123@deleted.invalid',
      emailVerified: false,
      image: null,
      role: 'traveler',
      banned: true,
      banReason: ACCOUNT_DELETED_REASON,
      banExpires: null,
      updatedAt: now,
    });
  });

  it('gives each account its own e-mail, which stays unique', () => {
    expect(anonymizedUser('a').email).not.toBe(anonymizedUser('b').email);
  });
});

/**
 * A transaction that records what `deleteAccount` writes (no database here): `selects` are the
 * results of its reads, in order. Every write resolves to one row, so nothing looks missing.
 */
function recordingDb(selects: unknown[][]) {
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
  return { db: db as never, writes };
}

describe('deleteAccount', () => {
  const { trip, tripMembers, user, userOnboarding, swipes, account, session, accountErasure } =
    schema;
  const run = () => {
    const { db, writes } = recordingDb([
      [{ email: 'jane@example.com', banReason: null }],
      [
        { id: 'solo', deletedAt: null },
        { id: 'old', deletedAt: new Date(Date.UTC(2026, 0, 1)) },
        { id: 'group', deletedAt: null },
      ],
      [{ tripId: 'group', userId: 'friend', joinedAt: new Date(Date.UTC(2026, 0, 2)) }],
    ]);
    return { result: deleteAccount(db, 'u1'), writes };
  };

  it('counts the solo trips it keeps and the group trip it hands over', async () => {
    const { result } = run();
    await expect(result).resolves.toEqual({ deletedTrips: 2, transferredTrips: 1 });
  });

  it('never removes a trip or the user row, only anonymises and detaches them', async () => {
    const { result, writes } = run();
    await result;
    const deleted = writes.filter((w) => w.op === 'delete').map((w) => w.table);
    expect(deleted).not.toContain(trip);
    expect(deleted).not.toContain(user);
    const userUpdate = writes.find((w) => w.op === 'update' && w.table === user);
    expect(userUpdate?.values).toMatchObject({ name: 'Utilisateur supprimé', banned: true });
  });

  it('clears health data and detaches the kept trips from the account', async () => {
    const { result, writes } = run();
    await result;
    const tripUpdates = writes.filter((w) => w.op === 'update' && w.table === trip);
    // Soft delete of the live solo trip, the sensitive-data pass, the hand-over, the detachment.
    expect(tripUpdates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          values: expect.objectContaining({
            deletedAt: expect.any(Date),
            medicalConditions: null,
            dietaryRestrictions: null,
          }),
        }),
        expect.objectContaining({ values: { userId: 'friend' } }),
        expect.objectContaining({ values: { userId: expect.anything() } }),
      ]),
    );
  });

  it('erases everything that identifies the person', async () => {
    const { result, writes } = run();
    await result;
    const deleted = writes.filter((w) => w.op === 'delete').map((w) => w.table);
    for (const table of [tripMembers, userOnboarding, swipes, account, session]) {
      expect(deleted).toContain(table);
    }
    expect(writes.some((w) => w.op === 'insert' && w.table === accountErasure)).toBe(true);
  });

  it('does nothing for an account already anonymised', async () => {
    const { db, writes } = recordingDb([[{ email: 'x', banReason: ACCOUNT_DELETED_REASON }]]);
    await expect(deleteAccount(db, 'u1')).resolves.toEqual({
      deletedTrips: 0,
      transferredTrips: 0,
    });
    expect(writes).toEqual([]);
  });
});
