import { describe, expect, it } from 'vitest';
import { createTRPCRouter, creatorProcedure } from './init.js';

// No product procedure uses creatorProcedure yet: a one-route router exercises the guard.
const router = createTRPCRouter({ ping: creatorProcedure.query(() => 'ok') });

function callerAs(role: string | null) {
  const user = role ? { id: 'u1', email: 'u1@seego.fr', role } : null;
  return router.createCaller({ user, session: user ? { user, session: {} } : null } as never);
}

describe('creatorProcedure', () => {
  it('rejects anonymous callers', async () => {
    await expect(callerAs(null).ping()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('rejects travelers', async () => {
    await expect(callerAs('traveler').ping()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects admins without the creator role', async () => {
    await expect(callerAs('admin').ping()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it.each(['creator', 'admin,creator'])('lets a %s through', async (role) => {
    await expect(callerAs(role).ping()).resolves.toBe('ok');
  });
});
