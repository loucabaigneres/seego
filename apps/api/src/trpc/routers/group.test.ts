import { createClient, trip } from '@seego/database';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/email.js', () => ({ sendWaitlistConfirmation: vi.fn() }));
// CI has no .env: env.ts would exit while the router's imports load.
vi.mock('../../env.js', () => ({
  env: {
    NODE_ENV: 'test',
    PORT: 3000,
    DATABASE_URL: 'postgres://user:pass@localhost:1/none',
    BETTER_AUTH_SECRET: 'test-secret-0123456789',
    BETTER_AUTH_URL: 'http://localhost:3000',
    GOOGLE_CLIENT_ID: 'test',
    GOOGLE_CLIENT_SECRET: 'test',
    FRONTEND_URL: 'http://localhost:5173',
    AI_MODEL: 'google:gemini-flash-lite-latest',
    RESEND_API_KEY: 're_test',
  },
}));

const { appRouter } = await import('../router.js');
const { findMembership, generateInvitePayload, INVITE_CODE_LENGTH, summarizeMembers } =
  await import('./group.js');

const TRIP_ID = '00000000-0000-4000-8000-000000000001';
const ME = 'user-me';

// Never connects: only used to render SQL.
const sqlOnly = createClient('postgres://user:pass@localhost:1/none');

function callerWith(db: Record<string, unknown>) {
  return appRouter.createCaller({ db, user: { id: ME }, session: {} } as never);
}

/** A db whose caller has this membership (or none) on the trip. */
function dbWithMembership(role: 'owner' | 'member' | null) {
  const deleteWhere = vi.fn().mockResolvedValue(undefined);
  const updateSet = vi.fn(() => ({
    where: () => ({ returning: vi.fn().mockResolvedValue([{ id: TRIP_ID }]) }),
  }));
  return {
    db: {
      // findMembership's live-trips subquery, only built here.
      select: () => ({ from: () => ({ where: () => ({}) }) }),
      update: () => ({ set: updateSet }),
      query: {
        tripMembers: {
          findFirst: vi
            .fn()
            .mockResolvedValue(role ? { tripId: TRIP_ID, userId: ME, role } : undefined),
        },
      },
      delete: () => ({ where: deleteWhere }),
    },
    deleteWhere,
    updateSet,
  };
}

describe('generateInvitePayload', () => {
  it('makes upper-case codes without look-alike characters, valid 24 h', () => {
    for (let i = 0; i < 200; i++) {
      const { inviteCode, inviteCodeExpiresAt } = generateInvitePayload();
      expect(inviteCode).toMatch(new RegExp(`^[A-HJ-NP-Z2-9]{${INVITE_CODE_LENGTH}}$`));
      expect(inviteCodeExpiresAt.getTime() - Date.now()).toBeGreaterThan(23.9 * 3600 * 1000);
    }
  });
});

describe('summarizeMembers', () => {
  it('counts members and keeps the owner first, then the earliest 3 by join date', () => {
    const at = (d: number) => new Date(2026, 10, d);
    const rows = [
      { tripId: 'a', id: 'u3', name: 'Inès', role: 'member' as const, joinedAt: at(3) },
      { tripId: 'a', id: 'u4', name: 'Hugo', role: 'member' as const, joinedAt: at(4) },
      { tripId: 'a', id: 'u2', name: 'Tom', role: 'member' as const, joinedAt: at(2) },
      { tripId: 'a', id: 'u1', name: 'Léa', role: 'owner' as const, joinedAt: at(5) },
      { tripId: 'b', id: 'u2', name: 'Tom', role: 'owner' as const, joinedAt: at(1) },
    ];
    const byTrip = summarizeMembers(rows);
    expect(byTrip.get('a')).toEqual({
      memberCount: 4,
      ownerName: 'Léa',
      members: [
        { id: 'u1', name: 'Léa' },
        { id: 'u2', name: 'Tom' },
        { id: 'u3', name: 'Inès' },
      ],
    });
    expect(byTrip.get('b')).toEqual({
      memberCount: 1,
      ownerName: 'Tom',
      members: [{ id: 'u2', name: 'Tom' }],
    });
  });
});

describe('joinGroupTrip', () => {
  it('finds the trip whatever the case and spaces of the typed code', async () => {
    const findFirst = vi.fn().mockResolvedValue(undefined);
    const caller = callerWith({ query: { trip: { findFirst } } });

    await expect(caller.group.joinGroupTrip({ inviteCode: ' pkb-5uku ' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    const { where } = findFirst.mock.calls[0][0];
    const { sql, params } = sqlOnly.query.trip.findFirst({ where }).toSQL();
    // Both sides upper-cased: older mixed-case codes stored as "PkB-5ukU" match too.
    expect(sql).toMatch(/upper\("trip"\."invite_code"\) = \$\d/);
    expect(params).toContain('PKB-5UKU');
  });
});

describe('getGroupMembers', () => {
  it('refuses a user who is not a member of the trip', async () => {
    const { db } = dbWithMembership(null);
    await expect(callerWith(db).group.getGroupMembers({ tripId: TRIP_ID })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});

describe('leaveGroupTrip', () => {
  it('refuses the host, who must delete the trip instead', async () => {
    const { db, deleteWhere } = dbWithMembership('owner');
    await expect(callerWith(db).group.leaveGroupTrip({ tripId: TRIP_ID })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(deleteWhere).not.toHaveBeenCalled();
  });

  it('refuses someone who is not a member', async () => {
    const { db } = dbWithMembership(null);
    await expect(callerWith(db).group.leaveGroupTrip({ tripId: TRIP_ID })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('removes a member from the trip', async () => {
    const { db, deleteWhere } = dbWithMembership('member');
    await expect(callerWith(db).group.leaveGroupTrip({ tripId: TRIP_ID })).resolves.toEqual({
      success: true,
    });
    expect(deleteWhere).toHaveBeenCalledOnce();
  });
});

describe('saveTripToAccount', () => {
  const GUEST = 'guest_11111111-2222-4333-8444-555555555555';

  /** The SQL of the update `saveTripToAccount` runs for this caller (it finds no trip). */
  async function saveTripSql(guestId: string | null) {
    const where = vi.fn().mockReturnValue({ returning: async () => [] });
    const db = { update: () => ({ set: () => ({ where }) }) };
    const caller = appRouter.createCaller({ db, user: { id: ME }, session: {}, guestId } as never);

    await expect(caller.user.saveTripToAccount({ tripId: TRIP_ID })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    return sqlOnly.update(trip).set({ status: 'finalized' }).where(where.mock.calls[0][0]).toSQL();
  }

  it("only takes the caller's own trips, never another guest's", async () => {
    const { sql, params } = await saveTripSql(null);
    expect(sql).not.toContain('like');
    expect(sql).toContain('"deleted_at" is null');
    expect(params).toEqual(['finalized', TRIP_ID, ME]);
  });

  it('also takes the trips this device made as a guest', async () => {
    const { params } = await saveTripSql(GUEST);
    expect(params).toEqual(expect.arrayContaining([TRIP_ID, ME, GUEST]));
  });
});

describe('findMembership', () => {
  it('ignores the memberships of a deleted trip', async () => {
    const findFirst = vi.fn().mockResolvedValue(undefined);
    const db = { select: sqlOnly.select.bind(sqlOnly), query: { tripMembers: { findFirst } } };
    await findMembership({ db, user: { id: ME } } as never, TRIP_ID);

    const { where } = findFirst.mock.calls[0][0];
    const { sql } = sqlOnly.query.tripMembers.findFirst({ where }).toSQL();
    expect(sql).toMatch(/in \(select "id" from "trip" where "trip"\."deleted_at" is null\)/);
  });
});

describe('deleteGroupTrip', () => {
  it('refuses a member who is not the host', async () => {
    const { db, updateSet } = dbWithMembership('member');
    await expect(callerWith(db).group.deleteGroupTrip({ tripId: TRIP_ID })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(updateSet).not.toHaveBeenCalled();
  });

  it('soft-deletes the trip for the host, without removing any row', async () => {
    const { db, updateSet, deleteWhere } = dbWithMembership('owner');
    await expect(callerWith(db).group.deleteGroupTrip({ tripId: TRIP_ID })).resolves.toEqual({
      success: true,
    });
    // The trip keeps its rows, but not the health and diet answers.
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        deletedAt: expect.any(Date),
        dietaryRestrictions: null,
        medicalConditions: null,
      }),
    );
    expect(deleteWhere).not.toHaveBeenCalled();
  });
});
