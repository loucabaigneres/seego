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

const { appRouter } = await import('../trpc/router.js');
const { callerIdentities, getAccessibleTrip, parseGuestId, requireCallerIdentity } =
  await import('./tripAccess.js');

const TRIP_ID = '00000000-0000-4000-8000-000000000001';
const OWNER = 'user-owner';
const GUEST = 'guest_11111111-2222-4333-8444-555555555555';
const OTHER_GUEST = 'guest_99999999-2222-4333-8444-555555555555';

const tripRow = {
  id: TRIP_ID,
  userId: OWNER,
  title: 'Voyage à Lisbonne',
  destination: 'Lisbonne',
  numberOfPeople: 2,
  ages: [30, 31],
  intensity: 'balanced',
  averagePrice: 'mid',
  startDate: '2026-12-01',
  durationDays: 3,
  dietaryRestrictions: 'vegan',
  medicalConditions: 'asthma',
  interests: ['culture'],
  status: 'draft',
  isPremium: false,
  confirmed: false,
  createdAt: new Date('2026-11-01'),
  updatedAt: new Date('2026-11-01'),
  deletedAt: null,
  isGroup: false,
  inviteCode: null,
  inviteCodeExpiresAt: null,
};

/** A query builder that resolves to `rows` whatever is chained on it. */
function chain(rows: unknown[]) {
  const builder: Record<string, unknown> = {};
  const self = new Proxy(builder, {
    get: (_target, prop) => {
      if (prop === 'then') return (resolve: (v: unknown) => void) => resolve(rows);
      return () => self;
    },
  });
  return self;
}

/** A db holding `trip` (or none) and the caller's membership (or none). */
function makeDb(options: { trip?: Record<string, unknown> | null; isMember?: boolean } = {}) {
  const found = options.trip === undefined ? tripRow : options.trip;
  return {
    query: {
      trip: { findFirst: vi.fn().mockResolvedValue(found ?? undefined) },
      tripMembers: {
        findFirst: vi
          .fn()
          .mockResolvedValue(options.isMember ? { tripId: TRIP_ID, role: 'member' } : undefined),
      },
    },
    select: () => chain([]),
  };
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

describe('parseGuestId', () => {
  it('keeps a well-formed guest id', () => {
    expect(parseGuestId(GUEST)).toBe(GUEST);
    expect(parseGuestId([GUEST, OTHER_GUEST])).toBe(GUEST);
  });

  it('rejects anything else, so a header cannot claim an account id', () => {
    expect(parseGuestId(undefined)).toBeNull();
    expect(parseGuestId('')).toBeNull();
    expect(parseGuestId('guest')).toBeNull();
    expect(parseGuestId(OWNER)).toBeNull();
    expect(parseGuestId(`${GUEST} `)).toBeNull();
  });
});

describe('caller identity', () => {
  it('lists the account first, then the guest id', () => {
    expect(callerIdentities({ user: { id: OWNER }, guestId: GUEST })).toEqual([OWNER, GUEST]);
    expect(callerIdentities({ user: null, guestId: null })).toEqual([]);
  });

  it('refuses to record anything without an identity', () => {
    expect(() => requireCallerIdentity({ user: null, guestId: null })).toThrow(
      expect.objectContaining({ code: 'BAD_REQUEST' }),
    );
    expect(requireCallerIdentity({ user: null, guestId: GUEST })).toBe(GUEST);
    expect(requireCallerIdentity({ user: { id: OWNER }, guestId: GUEST })).toBe(OWNER);
  });
});

describe('getAccessibleTrip', () => {
  it('lets the account owner in', async () => {
    const db = makeDb();
    const result = await getAccessibleTrip({ db, user: { id: OWNER } } as never, TRIP_ID);
    expect(result.isOwner).toBe(true);
    expect(db.query.tripMembers.findFirst).not.toHaveBeenCalled();
  });

  it('lets the guest who created the trip in', async () => {
    const db = makeDb({ trip: { ...tripRow, userId: GUEST } });
    const result = await getAccessibleTrip({ db, user: null, guestId: GUEST } as never, TRIP_ID);
    expect(result.isOwner).toBe(true);
  });

  it('still recognises the guest trip right after sign-in', async () => {
    const db = makeDb({ trip: { ...tripRow, userId: GUEST } });
    const ctx = { db, user: { id: OWNER }, guestId: GUEST };
    await expect(getAccessibleTrip(ctx as never, TRIP_ID)).resolves.toMatchObject({
      isOwner: true,
    });
  });

  it('lets a member of a group trip read it, but not as the owner', async () => {
    const db = makeDb({ trip: { ...tripRow, isGroup: true }, isMember: true });
    const ctx = { db, user: { id: 'user-member' } };
    await expect(getAccessibleTrip(ctx as never, TRIP_ID)).resolves.toMatchObject({
      isOwner: false,
    });
    await expect(
      getAccessibleTrip(ctx as never, TRIP_ID, { ownerOnly: true }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('answers NOT_FOUND to anyone else, as for a missing trip', async () => {
    const stranger = getAccessibleTrip({ db: makeDb(), user: { id: 'user-x' } } as never, TRIP_ID);
    await expect(stranger).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const otherGuest = { db: makeDb(), user: null, guestId: OTHER_GUEST };
    await expect(getAccessibleTrip(otherGuest as never, TRIP_ID)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    const nobody = { db: makeDb(), user: null, guestId: null };
    await expect(getAccessibleTrip(nobody as never, TRIP_ID)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    const missing = { db: makeDb({ trip: null }), user: { id: OWNER } };
    await expect(getAccessibleTrip(missing as never, TRIP_ID)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('never matches the old shared "guest" owner', async () => {
    const db = makeDb({ trip: { ...tripRow, userId: 'guest' } });
    const ctx = { db, user: null, guestId: parseGuestId('guest') };
    await expect(getAccessibleTrip(ctx as never, TRIP_ID)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});

describe('discovery.getTrip', () => {
  it('refuses a caller without any identity (report case 50)', async () => {
    const caller = callerWith(makeDb(), {});
    await expect(caller.discovery.getTrip({ tripId: TRIP_ID })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('refuses another user and another guest', async () => {
    for (const identity of [{ userId: 'user-x' }, { guestId: OTHER_GUEST }]) {
      const caller = callerWith(makeDb(), identity);
      await expect(caller.discovery.getTrip({ tripId: TRIP_ID })).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    }
  });

  it('sends the owner no owner id nor personal answers', async () => {
    const caller = callerWith(makeDb(), { userId: OWNER });
    const { trip } = await caller.discovery.getTrip({ tripId: TRIP_ID });

    expect(trip.isOwner).toBe(true);
    expect(trip.destination).toBe('Lisbonne');
    for (const key of ['userId', 'deletedAt', 'ages', 'dietaryRestrictions', 'medicalConditions']) {
      expect(trip).not.toHaveProperty(key);
    }
  });

  it('lets a group member read the trip and its invite code', async () => {
    const db = makeDb({
      trip: { ...tripRow, isGroup: true, inviteCode: 'ABCD2345' },
      isMember: true,
    });
    const { trip } = await callerWith(db, { userId: 'user-member' }).discovery.getTrip({
      tripId: TRIP_ID,
    });
    expect(trip.isOwner).toBe(false);
    expect(trip.inviteCode).toBe('ABCD2345');
    expect(trip).not.toHaveProperty('medicalConditions');
  });
});

describe('getTripConfiguration', () => {
  it('gives the owner their saved answers back', async () => {
    const config = await callerWith(makeDb(), { userId: OWNER }).getTripConfiguration({
      tripId: TRIP_ID,
    });
    expect(config).toMatchObject({ ages: [30, 31], medicalConditions: 'asthma' });
    expect(config).not.toHaveProperty('userId');
    expect(config).not.toHaveProperty('inviteCode');
  });

  it('gives the guest owner their answers back', async () => {
    const db = makeDb({ trip: { ...tripRow, userId: GUEST } });
    const config = await callerWith(db, { guestId: GUEST }).getTripConfiguration({
      tripId: TRIP_ID,
    });
    expect(config.medicalConditions).toBe('asthma');
  });

  it('refuses strangers and even the members of a group trip', async () => {
    const memberDb = makeDb({ trip: { ...tripRow, isGroup: true }, isMember: true });
    const cases = [
      callerWith(makeDb(), {}),
      callerWith(makeDb(), { userId: 'user-x' }),
      callerWith(makeDb(), { guestId: OTHER_GUEST }),
      callerWith(memberDb, { userId: 'user-member' }),
    ];
    for (const caller of cases) {
      await expect(caller.getTripConfiguration({ tripId: TRIP_ID })).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    }
  });
});

describe('discovery.getReplacementCandidates', () => {
  it('refuses a stranger before reading any place', async () => {
    const db = makeDb();
    const caller = callerWith(db, { userId: 'user-x' });
    await expect(
      caller.discovery.getReplacementCandidates({ tripId: TRIP_ID, activityId: TRIP_ID }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('trip creation identity', () => {
  const form = {
    destination: 'Lisbonne',
    startDate: '2026-12-01',
    durationDays: 3,
    numberOfPeople: 2,
    ages: [30, 31],
    intensity: 'balanced' as const,
    averagePrice: 'mid' as const,
  };

  /** A db recording what `submitTripConfiguration` inserts. */
  function insertDb() {
    const values = vi.fn().mockReturnValue({ returning: async () => [{ id: TRIP_ID }] });
    return { db: { insert: () => ({ values }) }, values };
  }

  it('records a new trip under the guest id, not a shared "guest"', async () => {
    const { db, values } = insertDb();
    await callerWith(db, { guestId: GUEST }).submitTripConfiguration(form);
    expect(values.mock.calls[0][0]).toMatchObject({ userId: GUEST });
  });

  it('prefers the account once signed in', async () => {
    const { db, values } = insertDb();
    await callerWith(db, { userId: OWNER, guestId: GUEST }).submitTripConfiguration(form);
    expect(values.mock.calls[0][0]).toMatchObject({ userId: OWNER });
  });

  it('drops health and dietary answers from guests (GDPR art. 9)', async () => {
    const { db, values } = insertDb();
    const sensitive = { medicalConditions: 'asthma', dietaryRestrictions: 'halal' };
    await callerWith(db, { guestId: GUEST }).submitTripConfiguration({ ...form, ...sensitive });
    expect(values.mock.calls[0][0]).toMatchObject({
      medicalConditions: null,
      dietaryRestrictions: null,
    });
  });

  it('keeps health and dietary answers from signed-in users', async () => {
    const { db, values } = insertDb();
    const sensitive = { medicalConditions: 'asthma', dietaryRestrictions: 'halal' };
    await callerWith(db, { userId: OWNER }).submitTripConfiguration({ ...form, ...sensitive });
    expect(values.mock.calls[0][0]).toMatchObject(sensitive);
  });

  it('refuses to create an ownerless trip', async () => {
    const { db, values } = insertDb();
    await expect(callerWith(db, {}).submitTripConfiguration(form)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(values).not.toHaveBeenCalled();
  });

  it('starts a direct trip under a valid guest id only', async () => {
    const { db, values } = insertDb();
    await callerWith(db, {}).onboarding.startDirectTrip({ guestId: GUEST });
    expect(values.mock.calls[0][0]).toMatchObject({ userId: GUEST });

    // A forged id (another user's) is ignored: without a header, nothing is created.
    const forged = insertDb();
    await expect(
      callerWith(forged.db, {}).onboarding.startDirectTrip({ guestId: OWNER }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(forged.values).not.toHaveBeenCalled();
  });
});
