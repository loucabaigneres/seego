import { creatorApplication, creatorProfile } from '@seego/database';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, isNull, ne } from 'drizzle-orm';
import { hasRole } from '../../lib/adminRoles.js';
import { applyRefusal } from '../../lib/creatorRoles.js';
import { createTRPCRouter, protectedProcedure, rateLimited } from '../init.js';
import { applyCreatorSchema } from '../schemas/creator.js';

/** Postgres unique violation, raw or wrapped by Drizzle (`cause`). */
export function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === '23505' || e?.cause?.code === '23505';
}

const PENDING_MESSAGE = 'Tu as déjà une candidature en cours.';

/** `creator.*`: applying to become a creator, from the app. */
export const creatorRouter = createTRPCRouter({
  submitApplication: protectedProcedure
    .use(rateLimited('creatorApply', 3))
    .input(applyCreatorSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.user.id;
      const [[profile], [pending], [handleOwner]] = await Promise.all([
        ctx.db
          .select({ revokedAt: creatorProfile.revokedAt })
          .from(creatorProfile)
          .where(eq(creatorProfile.userId, userId))
          .limit(1),
        ctx.db
          .select({ id: creatorApplication.id })
          .from(creatorApplication)
          .where(
            and(eq(creatorApplication.userId, userId), eq(creatorApplication.status, 'pending')),
          )
          .limit(1),
        // A revoked creator may apply again with their own former handle.
        ctx.db
          .select({ userId: creatorProfile.userId })
          .from(creatorProfile)
          .where(and(eq(creatorProfile.handle, input.handle), ne(creatorProfile.userId, userId)))
          .limit(1),
      ]);

      const refusal = applyRefusal({
        // The active profile is the source of truth (as in myApplication and the admin grant):
        // an admin, or a role left without a profile, may still apply for a creator space.
        isActiveCreator: profile !== undefined && !profile.revokedAt,
        hasPending: pending !== undefined,
        handleTaken: handleOwner !== undefined,
      });
      if (refusal) throw new TRPCError({ code: 'BAD_REQUEST', message: refusal });

      try {
        const [created] = await ctx.db
          .insert(creatorApplication)
          .values({ userId, ...input })
          .returning({ id: creatorApplication.id });
        return { id: created.id };
      } catch (err) {
        // Double tap or two devices: the partial unique index keeps one pending application.
        if (isUniqueViolation(err))
          throw new TRPCError({ code: 'CONFLICT', message: PENDING_MESSAGE });
        throw err;
      }
    }),

  /** Creator status for the profile screen: active profile and latest application. */
  myApplication: protectedProcedure.query(async ({ ctx }) => {
    const [[profile], [application]] = await Promise.all([
      ctx.db
        .select({
          handle: creatorProfile.handle,
          bio: creatorProfile.bio,
          avatarUrl: creatorProfile.avatarUrl,
          socialLinks: creatorProfile.socialLinks,
        })
        .from(creatorProfile)
        .where(and(eq(creatorProfile.userId, ctx.user.id), isNull(creatorProfile.revokedAt)))
        .limit(1),
      ctx.db
        .select({
          id: creatorApplication.id,
          status: creatorApplication.status,
          handle: creatorApplication.handle,
          rejectionReason: creatorApplication.rejectionReason,
          createdAt: creatorApplication.createdAt,
        })
        .from(creatorApplication)
        .where(eq(creatorApplication.userId, ctx.user.id))
        .orderBy(desc(creatorApplication.createdAt))
        .limit(1),
    ]);
    return {
      isCreator: hasRole(ctx.user.role, 'creator') && profile !== undefined,
      profile: profile ?? null,
      application: application ?? null,
    };
  }),
});
