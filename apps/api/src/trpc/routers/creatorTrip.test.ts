import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/email.js', () => ({
  sendWaitlistConfirmation: vi.fn(),
  sendAdminRoleNotice: vi.fn(),
  sendCreatorNotice: vi.fn(),
}));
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
    S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
    S3_BUCKET: 'seego-media-test',
    S3_ACCESS_KEY_ID: 'key',
    S3_SECRET_ACCESS_KEY: 'secret',
    MEDIA_PUBLIC_URL: 'https://media.test',
  },
}));

const { appRouter } = await import('../router.js');

const MB = 1024 * 1024;
const TRIP_ID = '00000000-0000-4000-8000-000000000001';
const MEDIA_ID = '00000000-0000-4000-8000-000000000002';

/** Query builder stand-in: every chain resolves to the next queued result. */
function fakeDb(selects: unknown[][]) {
  const inserts: unknown[] = [];
  const chain = (result: unknown) => {
    const c: Record<string, unknown> = {
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve(result).then(resolve, reject),
    };
    for (const step of ['from', 'where', 'innerJoin', 'orderBy']) c[step] = () => c;
    for (const end of ['for', 'limit']) c[end] = async () => result;
    return c;
  };
  const db = {
    select: () => chain(selects.shift() ?? []),
    insert: () => ({
      values: (v: unknown) => {
        inserts.push(v);
        return { returning: async () => [{ id: MEDIA_ID }], onConflictDoNothing: async () => [] };
      },
    }),
    transaction: (fn: (tx: unknown) => unknown) => fn(db),
  };
  return { db, inserts };
}

function callerAs(role: string, db: unknown = {}) {
  const user = { id: 'u1', email: 'u1@seego.fr', role };
  return appRouter.createCaller({ db, user, session: { user, session: {} } } as never);
}

const photo = { tripId: TRIP_ID, type: 'photo', mime: 'image/jpeg', size: 2 * MB } as const;
const video = {
  tripId: TRIP_ID,
  type: 'video',
  mime: 'video/mp4',
  size: 20 * MB,
  durationMs: 59_000,
  thumbnailSize: 50_000,
} as const;

describe('creatorTrip.media.requestUpload', () => {
  it('is for creators only', async () => {
    await expect(callerAs('traveler').creatorTrip.media.requestUpload(photo)).rejects.toMatchObject(
      { code: 'FORBIDDEN' },
    );
  });

  it.each([
    ['a photo over 5 Mo', { ...photo, size: 5 * MB + 1 }],
    ['a video over 25 Mo', { ...video, size: 25 * MB + 1 }],
    ['an unknown format', { ...photo, mime: 'image/gif' }],
  ])('rejects %s before touching the database', async (_, input) => {
    await expect(callerAs('creator').creatorTrip.media.requestUpload(input)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });

  it('rejects a video over 60 s', async () => {
    const { db } = fakeDb([[{ id: TRIP_ID }], [{ total: 0, videos: 0 }]]);
    await expect(
      callerAs('creator', db).creatorTrip.media.requestUpload({ ...video, durationMs: 61_000 }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST', message: expect.stringMatching(/60 secondes/) });
  });

  it('enforces the trip quota', async () => {
    const { db, inserts } = fakeDb([[{ id: TRIP_ID }], [{ total: 20, videos: 1 }]]);
    await expect(
      callerAs('creator', db).creatorTrip.media.requestUpload(photo),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(inserts).toHaveLength(0);
  });

  it("refuses another creator's trip", async () => {
    const { db } = fakeDb([[]]);
    await expect(
      callerAs('creator', db).creatorTrip.media.requestUpload(photo),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('records a pending video and signs the file and its thumbnail', async () => {
    const { db, inserts } = fakeDb([[{ id: TRIP_ID }], [{ total: 3, videos: 1 }]]);
    const result = await callerAs('creator', db).creatorTrip.media.requestUpload(video);
    expect(result.mediaId).toBe(MEDIA_ID);
    expect(result.uploadUrl).toContain('/creators/u1/');
    expect(result.thumbnailUploadUrl).toContain('.jpg');
    expect(inserts[0]).toMatchObject({
      tripId: TRIP_ID,
      type: 'video',
      sizeBytes: 20 * MB,
      objectKey: expect.stringMatching(/\.mp4$/),
      thumbnailKey: expect.stringMatching(/\.jpg$/),
    });
  });
});

/** The locked trip and the reads after it, in order; records what is updated and deleted. */
function fakeTripDb(selects: unknown[][]) {
  const { db, inserts } = fakeDb(selects);
  const updates: Record<string, unknown>[] = [];
  const deletes: unknown[] = [];
  Object.assign(db, {
    update: () => ({
      set: (values: Record<string, unknown>) => {
        updates.push(values);
        return { where: async () => [] };
      },
    }),
    delete: (table: unknown) => {
      deletes.push(table);
      return { where: async () => [] };
    },
  });
  return { db, inserts, updates, deletes };
}
const draftTrip = { id: TRIP_ID, status: 'draft', durationDays: 7 };

describe('creatorTrip.saveDraft', () => {
  const infos = {
    title: ' Naples ',
    country: '',
    region: null,
    durationDays: 7,
    budgetPerPersonCents: 85_000,
    bestPeriod: 'Mai à juin',
    transports: ['train', 'ferry'],
    features: ['vegan'],
    featuresNote: '   ',
    shortDescription: null,
  };
  const draft = { tripId: TRIP_ID, draftStep: 2 };
  const save = (role: string, input: object, db: unknown = {}) =>
    callerAs(role, db).creatorTrip.saveDraft(input as never);

  it('is for creators only', async () => {
    await expect(save('traveler', draft)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it.each([
    ['an unknown transport', { transports: ['rocket'] }],
    ['an unknown feature', { features: ['rocket'] }],
    ['a description over 200 characters', { shortDescription: 'a'.repeat(201) }],
    ['more than 30 days', { durationDays: 31 }],
    ['a negative budget', { budgetPerPersonCents: -1 }],
  ])('rejects %s', async (_, change) => {
    const { db, updates } = fakeTripDb([[draftTrip]]);
    await expect(
      save('creator', { ...draft, infos: { ...infos, ...change } }, db),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(updates).toHaveLength(0);
  });

  it('accepts an incomplete draft and stores emptied fields as null', async () => {
    const { db, updates } = fakeTripDb([[draftTrip]]);
    await save('creator', { ...draft, infos }, db);
    expect(updates[0]).toMatchObject({
      ...infos,
      draftStep: 2,
      title: 'Naples',
      country: null,
      featuresNote: null,
    });
  });

  it('leaves the infos alone when only the step is saved', async () => {
    const { db, updates } = fakeTripDb([[draftTrip]]);
    await save('creator', draft, db);
    expect(Object.keys(updates[0]).sort()).toEqual(['draftStep', 'updatedAt']);
  });

  it('answers not found when no draft of the creator matches', async () => {
    const { db } = fakeTripDb([[]]);
    await expect(save('creator', draft, db)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses to shorten the trip over a day with stops', async () => {
    const { db, updates, deletes } = fakeTripDb([[draftTrip], [{ dayNumber: 6 }]]);
    await expect(
      save('creator', { ...draft, infos: { ...infos, durationDays: 5 } }, db),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST', message: expect.stringMatching(/jour 6/) });
    expect(updates).toHaveLength(0);
    expect(deletes).toHaveLength(0);
  });

  it('drops the empty days when the trip gets shorter', async () => {
    const { db, updates, deletes } = fakeTripDb([[draftTrip], []]);
    await save('creator', { ...draft, infos: { ...infos, durationDays: 5 } }, db);
    expect(deletes).toHaveLength(1);
    expect(updates[0]).toMatchObject({ durationDays: 5 });
  });

  it('does not write a published trip', async () => {
    const { db, updates } = fakeTripDb([[{ ...draftTrip, status: 'published' }]]);
    await expect(save('creator', draft, db)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(updates).toHaveLength(0);
  });
});

describe('creatorTrip.itinerary', () => {
  const STOP_ID = '00000000-0000-4000-8000-000000000003';
  const stop = {
    tripId: TRIP_ID,
    dayNumber: 1,
    type: 'restaurant',
    name: 'Sorbillo',
    location: {
      address: 'Via dei Tribunali 32',
      city: 'Naples',
      country: 'Italie',
      lat: 40.85,
      lng: 14.25,
    },
    startTime: '13:00',
    durationMin: 60,
    priceCents: 1000,
    tip: null,
    features: ['vegan'],
    photoMediaId: null,
    links: [],
  };
  const saveStop = (role: string, input: object, db: unknown = {}) =>
    callerAs(role, db).creatorTrip.itinerary.saveStop(input as never);

  it('is for creators only', async () => {
    await expect(saveStop('traveler', stop)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it.each([
    ['a feature of another type', { features: ['parking'] }],
    ['an impossible time', { startTime: '25:00' }],
    [
      'a link that is not a web address',
      { links: [{ url: 'javascript:alert(1)', type: 'website', isAffiliate: false }] },
    ],
    ['a missing name', { name: '  ' }],
  ])('rejects %s', async (_, change) => {
    await expect(saveStop('creator', { ...stop, ...change })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });

  it("refuses another creator's trip", async () => {
    const { db } = fakeTripDb([[]]);
    await expect(saveStop('creator', stop, db)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses a day past the end of the trip', async () => {
    const { db } = fakeTripDb([[draftTrip]]);
    await expect(saveStop('creator', { ...stop, dayNumber: 8 }, db)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });

  it('refuses a photo that is not in the trip', async () => {
    const { db } = fakeTripDb([[draftTrip], [{ id: 'day' }], []]);
    await expect(
      saveStop('creator', { ...stop, photoMediaId: MEDIA_ID }, db),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST', message: expect.stringMatching(/photo/) });
  });

  it('refuses an order that misses a stop', async () => {
    const { db, updates } = fakeTripDb([
      [draftTrip],
      [{ id: 'day' }],
      [{ id: STOP_ID }, { id: MEDIA_ID }],
    ]);
    await expect(
      callerAs('creator', db).creatorTrip.itinerary.reorderStops({
        tripId: TRIP_ID,
        dayNumber: 1,
        stopIds: [STOP_ID],
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(updates).toHaveLength(0);
  });
});
