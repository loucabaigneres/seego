import { createClient } from '@seego/database';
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
const { selectCreators, selectTripCards } = await import('../../lib/publicTrips.js');

const TRIP_ID = '00000000-0000-4000-8000-000000000001';

/** Query builder stand-in: every chain resolves to the next queued result. */
function guestCaller(...results: unknown[][]) {
  const chain = (result: unknown) => {
    const c: Record<string, unknown> = {
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve),
    };
    for (const step of ['from', 'where', 'innerJoin', 'leftJoin', 'orderBy', 'limit', 'offset'])
      c[step] = () => c;
    return c;
  };
  const db = { select: () => chain(results.shift() ?? []) };
  return appRouter.createCaller({ db, user: null, session: null } as never).creators;
}

const card = (id: number) => ({
  id: String(id),
  likeCount: id,
  copyCount: 1,
  handle: 'lea.enroute',
  avatarUrl: null,
  coverType: 'video',
  coverKey: 'a.mp4',
  coverThumbnailKey: 'a.jpg',
});
const cards = (count: number) => Array.from({ length: count }, (_, i) => card(i));

describe('creators.trip', () => {
  const trip = { id: TRIP_ID, durationDays: 2, handle: 'lea.enroute', avatarUrl: null };
  const stop = (dayNumber: number, word: string) => ({
    id: `stop-${word}`,
    dayNumber,
    startTime: '10:00:00',
    tip: `tip-${word}`,
    name: `name-${word}`,
    address: `address-${word}`,
    photoMediaId: `photo-${word}`,
    ownerUserId: null,
  });
  const link = (word: string) => ({ stopId: `stop-${word}`, url: `https://${word}.test` });

  it('gives a guest the offered days, and only the title of the others', async () => {
    const result = await guestCaller(
      [trip],
      [],
      [
        { dayNumber: 1, title: 'Naples', isFree: true },
        { dayNumber: 2, title: 'Pompéi', isFree: false },
      ],
      [stop(1, 'open'), stop(2, 'secret')],
      [link('open'), link('secret')],
    ).trip({ tripId: TRIP_ID });

    expect(result.days[0]).toMatchObject({
      isFree: true,
      stops: [{ name: 'name-open', links: [{ url: 'https://open.test' }] }],
    });
    expect(result.days[1]).toEqual({ dayNumber: 2, title: 'Pompéi', isFree: false });
    expect(result.stopCount).toBe(2);
    expect(JSON.stringify(result)).not.toContain('secret');
  });

  it('locks a day that has no row yet', async () => {
    const result = await guestCaller([{ ...trip, durationDays: 1 }]).trip({ tripId: TRIP_ID });
    expect(result.days).toEqual([{ dayNumber: 1, title: null, isFree: false }]);
  });

  it('is not found when no published trip matches', async () => {
    await expect(guestCaller([]).trip({ tripId: TRIP_ID })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});

describe('creators.feed', () => {
  it('gives the next page only when there is one', async () => {
    const first = await guestCaller(cards(11)).feed({ sort: 'likes', cursor: 10 });
    expect(first.trips).toHaveLength(10);
    expect(first.nextCursor).toBe(20);
    expect((await guestCaller(cards(10)).feed({ sort: 'copies' })).nextCursor).toBeNull();
  });

  it('shows a video by its poster', async () => {
    const { trips } = await guestCaller(cards(1)).feed({ sort: 'likes' });
    expect(trips[0].cover).toEqual({ type: 'video', imageUrl: 'https://media.test/a.jpg' });
  });

  it('refuses the sort by sales until there are any', async () => {
    await expect(guestCaller().feed({ sort: 'sales' } as never)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });
});

describe('creators.profile', () => {
  it('adds up the counters and keeps the account id private', async () => {
    const result = await guestCaller(
      [
        {
          userId: 'account-id',
          handle: 'lea.enroute',
          avatarUrl: null,
          bio: null,
          socialLinks: {},
        },
      ],
      cards(3),
    ).profile({ handle: 'Lea.EnRoute' });
    expect(result.stats).toEqual({ trips: 3, likes: 3, copies: 3 });
    expect(JSON.stringify(result)).not.toContain('account-id');
  });

  it('is not found for an unknown creator', async () => {
    await expect(guestCaller([]).profile({ handle: 'nobody' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});

// The stand-in above ignores the filters: read them in the SQL.
it.each([
  ['trip cards', (db: never) => selectTripCards(db)],
  ['creators', (db: never) => selectCreators(db, 10)],
])('%s: published trips of active creators only', (_, select) => {
  const { sql, params } = select(
    createClient('postgres://user:pass@localhost:1/none') as never,
  ).toSQL();
  expect(sql).toContain('"creator_trip"."status" = $');
  expect(params).toContain('published');
  expect(sql).toContain('"creator_trip"."deleted_at" is null');
  expect(sql).toContain('"creator_profile"."revoked_at" is null');
  expect(sql).toContain('"user"."banned" is not true');
});
