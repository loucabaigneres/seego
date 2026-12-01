import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import { env } from '../env.js';
import { RATE_LIMIT_MESSAGE, resolveClientIp } from '../lib/rateLimit.js';

/** Broad per-IP ceiling: a normal journey (quiz, swipe, planning) stays far below it. */
const GLOBAL_MAX_PER_MINUTE = 300;

/**
 * Not limited: /health (UptimeRobot) and the provider webhooks (Resend can send a burst of
 * events after a campaign; both are authenticated by a signature).
 */
function isExempt(request: FastifyRequest): boolean {
  const path = request.url.split('?')[0];
  return path === '/health' || path.startsWith('/webhooks/');
}

/**
 * Global per-IP rate limit on every route. The costly tRPC procedures have stricter,
 * per-procedure limits on top (`rateLimited` in trpc/init.ts).
 */
export async function registerRateLimit(
  server: FastifyInstance,
  { max = GLOBAL_MAX_PER_MINUTE, proxySecret = env.API_PROXY_SECRET } = {},
) {
  await server.register(rateLimit, {
    global: true,
    max,
    timeWindow: '1 minute',
    keyGenerator: (request) => resolveClientIp(request, proxySecret),
    allowList: (request) => isExempt(request),
    errorResponseBuilder: (request, context) => {
      if (request.url.startsWith('/trpc')) {
        // Shaped like a tRPC error so the clients surface `message` (a batched call gets
        // the same error for each of its operations).
        return {
          statusCode: context.statusCode,
          error: {
            message: RATE_LIMIT_MESSAGE,
            code: -32029,
            data: { code: 'TOO_MANY_REQUESTS', httpStatus: context.statusCode },
          },
        };
      }
      return {
        statusCode: context.statusCode,
        error: 'Too Many Requests',
        message: RATE_LIMIT_MESSAGE,
      };
    },
  });
}
