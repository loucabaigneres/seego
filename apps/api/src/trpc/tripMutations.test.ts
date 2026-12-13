import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/email.js', () => ({ sendWaitlistConfirmation: vi.fn() }));
// CI has no .env: env.ts would exit while the router's imports load.
vi.mock('../env.js', () => ({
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

const { appRouter } = await import('./router.js');

const TRIP_ID = '00000000-0000-4000-8000-000000000001';
const DAY_ID = '00000000-0000-4000-8000-000000000002';
const OWNER = 'user-owner';
const MEMBER = 'user-member';
const GUEST = 'guest_11111111-2222-4333-8444-555555555555';
const OTHER_GUEST = 'guest_99999999-2222-4333-8444-555555555555';

/** Thrown by the first query past the access check: reaching it means access was granted. */
const PAST_ACCESS = new Error('past the access check');
/** How tRPC reports it: wrapped in an INTERNAL_SERVER_ERROR (not a NOT_FOUND / BAD_REQUEST). */
const pastAccessError = { code: 'INTERNAL_SERVER_ERROR', cause: PAST_ACCESS };

/**
 * A db holding one trip (owned by `owner`, a group trip when `isGroup`) and, for `MEMBER`, a
 * membership. Every write or other read throws `PAST_ACCESS`, so a test sees whether the
 * procedure got past the access check without having to mock the rest of it.
 */
function makeDb({ owner = OWNER, isGroup = false } = {}) {
  const pastAccess = vi.fn(() => {
    throw PAST_ACCESS;
  });
  const db = {
    query: {
      trip: {
        findFirst: vi
          .fn()
          .mockResolvedValue({ id: TRIP_ID, userId: owner, isGroup, deletedAt: null }),
      },
      tripMembers: {
        findFirst: vi.fn(async (args: { where: (tm: unknown, ops: unknown) => unknown }) =>
          // Only MEMBER belongs to the group: read the user id the query filters on.
          memberFilter(args) === MEMBER && isGroup
            ? { tripId: TRIP_ID, role: 'member' }
            : undefined,
        ),
      },
    },
    select: pastAccess,
    update: pastAccess,
    insert: pastAccess,
    delete: pastAccess,
    transaction: pastAccess,
  };
  return { db, pastAccess };
}

/** The `user_id` a `tripMembers.findFirst` call filters on. */
function memberFilter(args: { where: (tm: unknown, ops: unknown) => unknown }) {
  let userId: unknown;
  args.where(
    { tripId: 'tripId', userId: 'userId' },
    {
      and: () => undefined,
      eq: (column: string, value: unknown) => {
        if (column === 'userId') userId = value;
      },
    },
  );
  return userId;
}

type Identity = { userId?: string; guestId?: string };

function callerWith(db: unknown, { userId, guestId }: Identity) {
  return appRouter.createCaller({
    db,
    user: userId ? { id: userId } : null,
    session: userId ? {} : null,
    guestId: guestId ?? null,
  } as never);
}

const form = {
  destination: 'Lisbonne',
  startDate: '2026-12-01',
  durationDays: 3,
  numberOfPeople: 2,
  ages: [30, 31],
  intensity: 'balanced' as const,
  averagePrice: 'mid' as const,
};

/** Every mutation that takes a trip id, called on TRIP_ID. */
const mutations = {
  submitTripConfiguration: (c: ReturnType<typeof callerWith>) =>
    c.submitTripConfiguration({ ...form, tripId: TRIP_ID }),
  saveTrip: (c: ReturnType<typeof callerWith>) =>
    c.discovery.saveTrip({ tripId: TRIP_ID, swipes: [] }),
  generateItinerary: (c: ReturnType<typeof callerWith>) =>
    c.discovery.generateItinerary({ tripId: TRIP_ID }),
  replaceActivity: (c: ReturnType<typeof callerWith>) =>
    c.discovery.replaceActivity({
      tripId: TRIP_ID,
      activityId: DAY_ID,
      discoveryContentId: DAY_ID,
    }),
  addActivity: (c: ReturnType<typeof callerWith>) =>
    c.discovery.addActivity({ tripId: TRIP_ID, dayId: DAY_ID, discoveryContentId: DAY_ID }),
  updatePlanning: (c: ReturnType<typeof callerWith>) =>
    c.discovery.updatePlanning({ tripId: TRIP_ID, days: [{ dayId: DAY_ID, activityIds: [] }] }),
};

/** The mutations a member of a group trip may run, like its owner. */
const sharedWithMembers = [
  'saveTrip',
  'generateItinerary',
  'replaceActivity',
  'addActivity',
  'updatePlanning',
];

describe.each(Object.entries(mutations))('%s', (name, run) => {
  it('refuses another user, another guest and an anonymous caller, before any write', async () => {
    for (const identity of [{ userId: 'user-x' }, { guestId: OTHER_GUEST }, {}]) {
      const { db, pastAccess } = makeDb();
      const result = run(callerWith(db, identity));
      // Anonymous creations answer BAD_REQUEST, unknown trips NOT_FOUND: never a success.
      await expect(result).rejects.toMatchObject({
        code: expect.stringMatching(/^(NOT_FOUND|BAD_REQUEST)$/),
      });
      expect(pastAccess).not.toHaveBeenCalled();
    }
  });

  it('lets the owner through, by account or by guest id', async () => {
    await expect(run(callerWith(makeDb().db, { userId: OWNER }))).rejects.toMatchObject(
      pastAccessError,
    );

    const guestDb = makeDb({ owner: GUEST }).db;
    await expect(run(callerWith(guestDb, { guestId: GUEST }))).rejects.toMatchObject(
      pastAccessError,
    );
  });

  const memberMay = sharedWithMembers.includes(name);
  it(`${memberMay ? 'lets' : 'refuses'} a member of the group trip`, async () => {
    const { db, pastAccess } = makeDb({ isGroup: true });
    const result = run(callerWith(db, { userId: MEMBER }));
    if (memberMay) {
      await expect(result).rejects.toMatchObject(pastAccessError);
    } else {
      await expect(result).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(pastAccess).not.toHaveBeenCalled();
    }
  });
});

describe('saveTrip', () => {
  it('rejects a trip id that is not a UUID instead of querying with it', async () => {
    const { db, pastAccess } = makeDb();
    await expect(
      callerWith(db, { userId: OWNER }).discovery.saveTrip({ tripId: 'abc', swipes: [] }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(db.query.trip.findFirst).not.toHaveBeenCalled();
    expect(pastAccess).not.toHaveBeenCalled();
  });
});
