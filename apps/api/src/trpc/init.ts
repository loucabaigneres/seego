import { initTRPC, TRPCError } from '@trpc/server';
import { hasRole } from '../lib/adminRoles.js';
import { z, ZodError } from 'zod';
import { isOutdated, UpgradeRequiredError } from '../lib/mobileVersion.js';
import { FixedWindowLimiter, RATE_LIMIT_MESSAGE } from '../lib/rateLimit.js';
import type { Context } from './context.js';

// Zod's built-in messages (the ones a schema does not override) in French, since clients show them.
z.config(z.locales.fr());

// Init tRPC with the context type
const t = initTRPC.context<Context>().create({
  // transformer: superjson
  // An input refused by Zod would otherwise reach the client as its issues serialized to JSON.
  errorFormatter: ({ shape, error }) => ({
    ...shape,
    message:
      error.cause instanceof ZodError
        ? (error.cause.issues[0]?.message ?? 'Données invalides.')
        : shape.message,
    // Tells the mobile app to show its "update required" screen (see lib/mobileVersion.ts).
    data: { ...shape.data, upgradeRequired: error.cause instanceof UpgradeRequiredError },
  }),
});

export const createTRPCRouter = t.router;

// Refuses the mobile versions the API no longer supports, before anything else runs.
const isSupportedApp = t.middleware(({ ctx, next }) => {
  if (ctx.mobileApp && isOutdated(ctx.mobileApp)) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Cette version de Seego n’est plus prise en charge. Mets l’app à jour.',
      cause: new UpgradeRequiredError(),
    });
  }
  return next();
});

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
export const publicProcedure = t.procedure.use(isSupportedApp);
// Protected route (requires authentication)
export const protectedProcedure = publicProcedure.use(isAuthed);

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
  if (!hasRole(ctx.user?.role, 'admin')) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Accès réservé aux administrateurs.',
    });
  }

  return next();
});

// Admin route (requires an authenticated user with the 'admin' role)
export const adminProcedure = protectedProcedure.use(isAdmin);

// Middleware to check that the authenticated user is a creator (being an admin is not enough)
const isCreator = t.middleware(({ ctx, next }) => {
  if (!hasRole(ctx.user?.role, 'creator')) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Accès réservé aux créateurs.',
    });
  }

  return next();
});

// Creator route (requires an authenticated user with the 'creator' role)
export const creatorProcedure = protectedProcedure.use(isCreator);
