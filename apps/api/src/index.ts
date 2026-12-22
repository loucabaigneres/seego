import cors from '@fastify/cors';
import * as Sentry from '@sentry/node';
import { fastifyTRPCPlugin, FastifyTRPCPluginOptions } from '@trpc/server/adapters/fastify';
import { fromNodeHeaders } from 'better-auth/node';
import { sql } from 'drizzle-orm';
import Fastify from 'fastify';
import { env } from './env.js';
import { scheduleTripAnonymization } from './lib/account/scheduleAnonymization.js';
import { auth, isApiOverHttps } from './lib/auth.js';
import { db } from './lib/db.js';
import { UpgradeRequiredError } from './lib/mobileVersion.js';
import { resolveTrustProxy } from './lib/trustProxy.js';
import { registerImageProxy } from './routes/image-proxy.js';
import { registerRateLimit } from './routes/rate-limit.js';
import { registerResendWebhook } from './routes/resend-webhook.js';
import { registerSentryTunnel } from './routes/sentry-tunnel.js';
import { registerTallyWebhook } from './routes/tally-webhook.js';
import { registerUnsubscribe } from './routes/unsubscribe.js';
import { registerVote } from './routes/vote.js';
import { createContext } from './trpc/context.js';
import { AppRouter, appRouter } from './trpc/router.js';
import { APP_VERSION } from './version.js';

const server = Fastify({
  logger: true,
  // Behind Cloudflare and Render's load balancer, request.ip must be the client, not a proxy:
  // every rate limit is keyed on it. Trusted proxies are networks, not a hop count.
  trustProxy: resolveTrustProxy({ nodeEnv: env.NODE_ENV, override: env.TRUST_PROXY }),
});

// Identifies the build actually running (GIT_SHA is baked into the Docker image by the CD).
const buildInfo = {
  version: APP_VERSION,
  gitSha: process.env.GIT_SHA ?? 'unknown',
  nodeEnv: env.NODE_ENV,
  betterAuthUrl: env.BETTER_AUTH_URL,
  crossSiteSessionCookie: isApiOverHttps, // true => session cookie is SameSite=None; Secure
};

await server.register(cors, {
  origin: (origin, callback) => {
    if (!origin) {
      return callback(null, true);
    }

    if (origin === 'https://www.seego.fr' || origin === 'https://seego-landing-page.vercel.app') {
      return callback(null, true);
    }

    if (
      origin === 'https://app.seego.fr' ||
      origin === 'https://app-staging.seego.fr' ||
      origin === 'https://seego-app-iota.vercel.app'
    ) {
      return callback(null, true);
    }

    // Back-office (apps/admin).
    if (origin === 'https://admin.seego.fr' || origin === 'https://admin-staging.seego.fr') {
      return callback(null, true);
    }

    if (origin.startsWith('http://localhost')) {
      return callback(null, true);
    }

    if (origin.endsWith('.vercel.app')) {
      return callback(null, true);
    }

    return callback(null, false);
  },
  credentials: true, // Allow cookies to be sent in cross-origin requests
  allowedHeaders: ['Content-Type', 'Authorization', 'trpc-accept', 'x-seego-guest-id'], // Allow these headers in requests
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'], // Allow these HTTP methods
});

await registerRateLimit(server);

server.get('/health', async (request, reply) => {
  try {
    await db.execute(sql`SELECT 1`);
    return { status: 'ok', timestamp: new Date().toISOString(), ...buildInfo };
  } catch (error) {
    server.log.error(error, 'Health check DB error');
    reply.status(500);
    return { status: 'error', message: (error as Error).message };
  }
});

server.route({
  method: ['GET', 'POST'],
  url: '/api/auth/*',
  async handler(request, reply) {
    try {
      const url = new URL(request.url, `http://${request.headers.host}`);
      const headers = fromNodeHeaders(request.headers);

      const req = new Request(url.toString(), {
        method: request.method,
        headers,
        // Form posts (Apple's `form_post` callback) arrive as the raw string (parser registered in
        // routes/unsubscribe.ts): forward them as is, JSON-encoding them would break Better Auth.
        ...(request.body
          ? {
              body: typeof request.body === 'string' ? request.body : JSON.stringify(request.body),
            }
          : {}),
      });

      const response = await auth.handler(req);

      reply.status(response.status);
      response.headers.forEach((value, key) => reply.header(key, value));
      return reply.send(response.body ? await response.text() : null);
    } catch (error) {
      server.log.error(error, 'Authentication Error');
      return reply.status(500).send({ error: 'Internal authentication error' });
    }
  },
});

// Serves catalog images without CORS restrictions, for the PDF renderer.
registerImageProxy(server);

// Newsletter opt-out link (GET confirmation page + POST, also used for one-click unsubscribe).
registerUnsubscribe(server);

// Newsletter poll links (GET confirmation page + POST vote).
registerVote(server);

// Resend events (opt-outs made through Resend's own unsubscribe link).
registerResendWebhook(server);

// Error reports of the web and admin apps, relayed to Sentry (see the route for why).
registerSentryTunnel(server);

// Tally survey submissions (e-mail left at the end of the survey → waitlist lead).
registerTallyWebhook(server);

// Register the tRPC plugin with the Fastify server
await server.register(fastifyTRPCPlugin, {
  prefix: '/trpc',
  trpcOptions: {
    router: appRouter,
    createContext,
    onError({ path, type, error, ctx }) {
      // Not an error on our side: only worth knowing which versions are still around.
      if (error.cause instanceof UpgradeRequiredError) {
        server.log.info({ mobileApp: ctx?.mobileApp }, 'Mobile app refused');
        return;
      }
      console.error(`Error in tRPC handler on path '${path}':`, error);

      // Expected errors (NOT_FOUND, UNAUTHORIZED, TOO_MANY_REQUESTS…) are thrown on purpose:
      // only unexpected crashes, which tRPC always maps to INTERNAL_SERVER_ERROR, go to Sentry.
      if (error.code !== 'INTERNAL_SERVER_ERROR') return;

      Sentry.withScope((scope) => {
        scope.setTag('trpc.path', path ?? 'unknown');
        scope.setTag('trpc.type', type);
        // Id only: never e-mail or name (see dataCollection in instrument.ts).
        if (ctx?.user) scope.setUser({ id: ctx.user.id });
        Sentry.captureException(error.cause ?? error);
      });
    },
  } satisfies FastifyTRPCPluginOptions<AppRouter>['trpcOptions'],
});

(async () => {
  try {
    // Listen on port 3000 and bind to all network interfaces for Docker compatibility
    await server.listen({ port: env.PORT, host: '0.0.0.0' });
    server.log.info(buildInfo, 'API started');
    scheduleTripAnonymization(db);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
})();
