import type { FastifyInstance } from 'fastify';

import { env } from '../env.js';
import { sentryTunnelTarget } from '../lib/sentryTunnel.js';

/**
 * POST /sentry-tunnel — relays the error reports of the web and admin apps to Sentry
 * (the browser SDK's `tunnel` option, reached through the Vercel `/api/*` proxy in production).
 *
 * - Ad blockers drop requests to *.sentry.io, not to our own domain.
 * - The admin's Content-Security-Policy only allows `connect-src 'self'`.
 * - Sentry sees the API's IP address, never the visitor's.
 *
 * Envelopes are forwarded untouched, as raw text, so this route parses any body as a string
 * in its own encapsulated scope.
 */
export function registerSentryTunnel(server: FastifyInstance) {
  void server.register(async (scope) => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', { parseAs: 'string' }, (_req, body, done) => {
      done(null, body);
    });

    scope.post('/sentry-tunnel', async (request, reply) => {
      if (!env.SENTRY_DSN) {
        return reply.status(503).send({ error: 'Sentry not configured' });
      }

      const envelope = typeof request.body === 'string' ? request.body : '';
      const target = sentryTunnelTarget(envelope, new URL(env.SENTRY_DSN).host);
      if (!target) {
        return reply.status(400).send({ error: 'Invalid envelope' });
      }

      try {
        const upstream = await fetch(target, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-sentry-envelope' },
          body: envelope,
        });
        return reply.status(upstream.status).send();
      } catch (error) {
        request.log.warn(error, 'Sentry tunnel: upstream unreachable');
        return reply.status(502).send({ error: 'Sentry unreachable' });
      }
    });
  });
}
