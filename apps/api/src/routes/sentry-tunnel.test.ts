import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';

import { LOCAL_TRUSTED_PROXIES } from '../lib/trustProxy.js';

// CI has no .env: env.ts would exit on import.
vi.mock('../env.js', () => ({
  env: { NODE_ENV: 'test', SENTRY_DSN: 'https://key@o1.ingest.de.sentry.io/2' },
}));

const { registerRateLimit } = await import('./rate-limit.js');
const { registerSentryTunnel, SENTRY_TUNNEL_MAX_PER_MINUTE } = await import('./sentry-tunnel.js');

async function buildServer() {
  const server = Fastify({ trustProxy: LOCAL_TRUSTED_PROXIES });
  await registerRateLimit(server, { max: 2 });
  registerSentryTunnel(server);
  server.get('/trpc/feed', async () => ({ result: {} }));
  return server;
}

const fromIp = { 'x-forwarded-for': '198.51.100.7' };

describe('Sentry tunnel rate limit', () => {
  it('has its own counter, apart from the global limit', async () => {
    const server = await buildServer();
    // An invalid envelope is refused before any call to Sentry.
    const send = () =>
      server.inject({ method: 'POST', url: '/sentry-tunnel', headers: fromIp, payload: 'x' });

    for (let i = 0; i < SENTRY_TUNNEL_MAX_PER_MINUTE; i++) {
      expect((await send()).statusCode).toBe(400);
    }
    const limited = await send();
    expect(limited.statusCode).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();

    // The visitor's global budget (2 here) is untouched by the error reports.
    const api = await server.inject({ url: '/trpc/feed', headers: fromIp });
    expect(api.statusCode).toBe(200);
  });
});
