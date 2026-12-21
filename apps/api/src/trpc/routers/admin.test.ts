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
    AI_MODEL: 'mistral:mistral-small-2603',
    RESEND_API_KEY: 're_test',
  },
}));

const { appRouter } = await import('../router.js');

const lead = { id: '00000000-0000-4000-8000-000000000001', email: 'a@seego.fr' };

/** Minimal chainable stand-in for the two queries `admin.waitlist.list` runs. */
function fakeDb() {
  const items = {
    where: () => items,
    orderBy: () => items,
    limit: () => items,
    offset: async () => [lead],
  };
  const counted = { where: async () => [{ total: 1 }] };
  return {
    select: (fields?: unknown) => ({ from: () => (fields ? counted : items) }),
  };
}

function callerAs(role: string | null) {
  const user = role ? { id: 'u1', email: 'admin@seego.fr', role } : null;
  return appRouter.createCaller({
    db: fakeDb(),
    user,
    session: user ? { user, session: {} } : null,
  } as never);
}

describe('admin.waitlist.list', () => {
  it('rejects anonymous callers', async () => {
    await expect(callerAs(null).admin.waitlist.list({})).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
  });

  it('rejects signed-in users without the admin role', async () => {
    await expect(callerAs('traveler').admin.waitlist.list({})).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('returns the leads and the total to admins', async () => {
    await expect(callerAs('admin').admin.waitlist.list({ search: 'a@' })).resolves.toEqual({
      items: [lead],
      total: 1,
    });
  });

  it('caps the page size', async () => {
    await expect(callerAs('admin').admin.waitlist.list({ pageSize: 500 })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });
});

describe('admin.admins', () => {
  it('reserves every procedure to admins', async () => {
    const traveler = callerAs('traveler').admin.admins;
    await expect(traveler.list()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(traveler.lookup({ email: 'a@seego.fr' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      traveler.grant({ userId: 'u2', confirmEmail: 'a@seego.fr', password: 'x' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(traveler.revoke({ userId: 'u2', password: 'x' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('rejects a malformed e-mail before touching the database', async () => {
    await expect(
      callerAs('admin').admin.admins.lookup({ email: 'not-an-email' }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });
});

describe('admin.catalog', () => {
  it('reserves every procedure to admins', async () => {
    const traveler = callerAs('traveler').admin.catalog;
    await expect(traveler.status()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(traveler.refresh()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('admin.email', () => {
  it('reserves every procedure to admins', async () => {
    const traveler = callerAs('traveler').admin.email;
    await expect(traveler.overview()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(traveler.sync()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(traveler.templates()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(traveler.broadcasts()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(traveler.sendTest({ templateId: 't' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      traveler.sendBroadcast({ broadcastId: 'b', confirmation: 'ENVOYER' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('refuses to send a broadcast without the typed confirmation word', async () => {
    await expect(
      callerAs('admin').admin.email.sendBroadcast({
        broadcastId: 'b',
        confirmation: 'envoyer' as 'ENVOYER',
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('keeps campaigns off when no waitlist segment is configured', async () => {
    const admin = callerAs('admin').admin.email;
    await expect(admin.sync()).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await expect(
      admin.createBroadcast({ templateId: 't', name: 'Bêta web' }),
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await expect(
      admin.sendBroadcast({ broadcastId: 'b', confirmation: 'ENVOYER' }),
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
  });
});

describe('admin.creators', () => {
  const applicationId = '00000000-0000-4000-8000-000000000002';

  it('reserves every procedure to admins', async () => {
    await expect(callerAs(null).admin.creators.applications()).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    const traveler = callerAs('traveler').admin.creators;
    await expect(traveler.list()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(traveler.applications()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(traveler.approve({ applicationId, handle: 'lea' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(traveler.reject({ applicationId, reason: 'non' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      traveler.grant({ userId: 'u2', confirmEmail: 'a@seego.fr', handle: 'lea' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(traveler.revoke({ userId: 'u2' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('requires a reason to reject an application', async () => {
    await expect(
      callerAs('admin').admin.creators.reject({ applicationId, reason: '  ' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
