import { initTRPC, TRPCError } from '@trpc/server';
import { isCreatorRole } from '../lib/creatorRoles.js';
import { FixedWindowLimiter, RATE_LIMIT_MESSAGE } from '../lib/rateLimit.js';
import type { Context } from './context.js';

// Init tRPC with the context type
const t = initTRPC.context<Context>().create({
  // transformer: superjson
});

export const createTRPCRouter = t.router;

// Middleware to check if the user is authenticated
const isAuthed = t.middleware(({ ctx, next }) => {
  if (!ctx.user || !ctx.session) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'Vous devez être connecté pour effectuer cette action.',
    });
  }

  // If the user is authenticated, proceed to the next middleware or resolver
  return next({
    ctx: {
      user: ctx.user,
      session: ctx.session,
    },
  });
});

// Public route (accessible without authentication)
export const publicProcedure = t.procedure;
// Protected route (requires authentication)
export const protectedProcedure = t.procedure.use(isAuthed);

/**
 * Stricter limit for a costly procedure (AI calls, scraping, e-mails, trip creation),
 * per signed-in user or, for guests, per client IP. The `guestId` sent by the client is
 * not used: anyone can make up a new one. Procedures sharing a `name` share a counter.
 * Calls without a user or an IP (server-side callers, tests) are not limited.
 */
const limiters = new Map<string, FixedWindowLimiter>();

export function rateLimited(name: string, maxPerMinute: number) {
  let limiter = limiters.get(name);
  if (!limiter) {
    limiter = new FixedWindowLimiter(maxPerMinute, 60_000);
    limiters.set(name, limiter);
  }
  return t.middleware(({ ctx, next }) => {
    const subject = ctx.user ? `user:${ctx.user.id}` : ctx.clientIp ? `ip:${ctx.clientIp}` : null;
    if (subject && !limiter.hit(`${name}:${subject}`)) {
      throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: RATE_LIMIT_MESSAGE });
    }
    return next();
  });
}

// Middleware to check that the authenticated user is an administrator (Better Auth admin plugin)
const isAdmin = t.middleware(({ ctx, next }) => {
  if (ctx.user?.role !== 'admin') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Accès réservé aux administrateurs.',
    });
  }

  return next();
});

// Admin route (requires an authenticated user with the 'admin' role)
export const adminProcedure = protectedProcedure.use(isAdmin);

// Middleware to check that the authenticated user is a creator (an admin also has the rights)
const isCreator = t.middleware(({ ctx, next }) => {
  if (!isCreatorRole(ctx.user?.role)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Accès réservé aux créateurs.',
    });
  }

  return next();
});

// Creator route (requires an authenticated user with the 'creator' or 'admin' role)
export const creatorProcedure = protectedProcedure.use(isCreator);
