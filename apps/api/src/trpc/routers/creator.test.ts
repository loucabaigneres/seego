import { describe, expect, it, vi } from 'vitest';
import { applyCreatorSchema } from '../schemas/creator.js';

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
  },
}));

const { appRouter } = await import('../router.js');

const validInput = {
  handle: ' @Lea.EnRoute',
  socialLinks: { tiktok: 'https://www.tiktok.com/@lea' },
  message: 'Hello',
};

/** Every select finds nothing; the insert fails as Postgres does on a second pending row. */
function dbWithPendingRace() {
  const rows = { where: () => rows, limit: async () => [], orderBy: () => rows };
  return {
    select: () => ({ from: () => rows }),
    insert: () => ({
      values: () => ({
        returning: async () => {
          throw Object.assign(new Error('duplicate key'), { code: '23505' });
        },
      }),
    }),
  };
}

function callerAs(user: { id: string; role: string } | null, db: unknown = {}) {
  return appRouter.createCaller({
    db,
    user,
    session: user ? { user, session: {} } : null,
  } as never);
}

describe('applyCreatorSchema', () => {
  it('normalises the handle', () => {
    const parsed = applyCreatorSchema.parse(validInput);
    expect(parsed.handle).toBe('lea.enroute');
  });

  it('requires at least one social link', () => {
    expect(applyCreatorSchema.safeParse({ ...validInput, socialLinks: {} }).success).toBe(false);
  });

  it('rejects a link on another host', () => {
    const input = { ...validInput, socialLinks: { instagram: 'https://evil.com/x' } };
    expect(applyCreatorSchema.safeParse(input).success).toBe(false);
  });
});

describe('creator.submitApplication', () => {
  it('rejects anonymous callers', async () => {
    await expect(callerAs(null).creator.submitApplication(validInput)).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  });

  it('turns a concurrent second pending application into CONFLICT', async () => {
    const caller = callerAs({ id: 'u1', role: 'traveler' }, dbWithPendingRace());
    await expect(caller.creator.submitApplication(validInput)).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'Tu as déjà une candidature en cours.',
    });
  });

  it('lets an admin without a creator profile apply', async () => {
    const caller = callerAs({ id: 'u1', role: 'admin' }, dbWithPendingRace());
    // Reaching the insert (CONFLICT from the race db) means "already creator" did not fire.
    await expect(caller.creator.submitApplication(validInput)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
  });
});
