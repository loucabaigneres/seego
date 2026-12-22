import {
  adminRoleEvents,
  creatorApplication,
  creatorProfile,
  type SocialLinks,
  user,
} from '@seego/database';
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, isNull, ne } from 'drizzle-orm';
import { withoutRole, withRole } from '../../../lib/adminRoles.js';
import { creatorGrantRefusal } from '../../../lib/creatorRoles.js';
import { sendCreatorNotice } from '../../../lib/email.js';
import type { Context } from '../../context.js';
import { adminProcedure, createTRPCRouter } from '../../init.js';
import {
  approveCreatorSchema,
  grantCreatorSchema,
  rejectCreatorSchema,
  revokeCreatorSchema,
} from '../../schemas/admin.js';
import { isUniqueViolation } from '../creator.js';
import { candidateColumns } from './admins.js';

type Tx = Parameters<Parameters<Context['db']['transaction']>[0]>[0];
type Actor = { id: string; email: string };

const HANDLE_TAKEN = 'Ce handle est déjà pris.';
const ALREADY_DECIDED = 'Cette candidature a déjà été traitée.';

const fail = (message: string): never => {
  throw new TRPCError({ code: 'BAD_REQUEST', message });
};

/**
 * Makes `userId` a creator inside the caller's transaction: checks the rules on the locked
 * account, (re)activates the profile, sets the role and records the grant.
 */
async function activateCreator(
  tx: Tx,
  opts: { userId: string; handle: string; socialLinks?: SocialLinks; confirmEmail?: string },
  actor: Actor,
) {
  const [target] = await tx
    .select(candidateColumns)
    .from(user)
    .where(eq(user.id, opts.userId))
    .for('update');
  const [[profile], [handleOwner]] = await Promise.all([
    tx
      .select({ revokedAt: creatorProfile.revokedAt })
      .from(creatorProfile)
      .where(eq(creatorProfile.userId, opts.userId)),
    tx
      .select({ userId: creatorProfile.userId })
      .from(creatorProfile)
      .where(and(eq(creatorProfile.handle, opts.handle), ne(creatorProfile.userId, opts.userId))),
  ]);
  const refusal = creatorGrantRefusal(target, {
    confirmEmail: opts.confirmEmail,
    isActiveCreator: profile !== undefined && !profile.revokedAt,
    handleTaken: handleOwner !== undefined,
  });
  if (refusal) fail(refusal);

  const now = new Date();
  try {
    await tx
      .insert(creatorProfile)
      .values({ userId: target.id, handle: opts.handle, socialLinks: opts.socialLinks ?? {} })
      .onConflictDoUpdate({
        target: creatorProfile.userId,
        // A direct grant keeps the links of a former profile.
        set: {
          handle: opts.handle,
          revokedAt: null,
          updatedAt: now,
          ...(opts.socialLinks ? { socialLinks: opts.socialLinks } : {}),
        },
      });
  } catch (err) {
    // Another creator took the handle between the check and the write.
    if (isUniqueViolation(err)) fail(HANDLE_TAKEN);
    throw err;
  }
  await tx
    .update(user)
    .set({ role: withRole(target.role, 'creator'), updatedAt: now })
    .where(eq(user.id, target.id));
  await tx.insert(adminRoleEvents).values({
    action: 'grant',
    role: 'creator',
    targetUserId: target.id,
    targetEmail: target.email,
    actorUserId: actor.id,
    actorEmail: actor.email,
  });
  return target;
}

/** Locks an application and checks it still waits for a decision. */
async function lockPendingApplication(tx: Tx, applicationId: string) {
  const [application] = await tx
    .select()
    .from(creatorApplication)
    .where(eq(creatorApplication.id, applicationId))
    .for('update');
  if (!application) throw new TRPCError({ code: 'NOT_FOUND', message: 'Candidature introuvable.' });
  if (application.status !== 'pending') fail(ALREADY_DECIDED);
  return application;
}

/** `admin.creators.*`: applications to review, current creators, granting/revoking the role. */
export const creatorsAdminRouter = createTRPCRouter({
  /** Active creators and the latest creator role changes (audit trail). */
  list: adminProcedure.query(async ({ ctx }) => {
    const [creators, events] = await Promise.all([
      ctx.db
        .select({
          userId: creatorProfile.userId,
          handle: creatorProfile.handle,
          name: user.name,
          email: user.email,
          since: creatorProfile.updatedAt,
        })
        .from(creatorProfile)
        .innerJoin(user, eq(user.id, creatorProfile.userId))
        .where(isNull(creatorProfile.revokedAt))
        .orderBy(asc(creatorProfile.handle)),
      ctx.db
        .select()
        .from(adminRoleEvents)
        .where(eq(adminRoleEvents.role, 'creator'))
        .orderBy(desc(adminRoleEvents.createdAt))
        .limit(20),
    ]);
    return { creators, events };
  }),

  // shortcut: no pagination, low volume expected; paginate past a hundred pending applications.
  applications: adminProcedure.query(({ ctx }) =>
    ctx.db
      .select({
        id: creatorApplication.id,
        handle: creatorApplication.handle,
        socialLinks: creatorApplication.socialLinks,
        message: creatorApplication.message,
        createdAt: creatorApplication.createdAt,
        userId: user.id,
        name: user.name,
        email: user.email,
      })
      .from(creatorApplication)
      .innerJoin(user, eq(user.id, creatorApplication.userId))
      .where(eq(creatorApplication.status, 'pending'))
      .orderBy(asc(creatorApplication.createdAt)),
  ),

  /**
   * "Valider" on a pending application (the person applied from the app): keeps its links;
   * the admin may adjust the handle (e.g. taken meanwhile).
   */
  approve: adminProcedure.input(approveCreatorSchema).mutation(async ({ ctx, input }) => {
    const actor = ctx.user;
    const target = await ctx.db.transaction(async (tx) => {
      const application = await lockPendingApplication(tx, input.applicationId);
      const target = await activateCreator(
        tx,
        { userId: application.userId, handle: input.handle, socialLinks: application.socialLinks },
        actor,
      );
      await tx
        .update(creatorApplication)
        .set({ status: 'approved', decidedByUserId: actor.id, decidedAt: new Date() })
        .where(eq(creatorApplication.id, application.id));
      return target;
    });
    void sendCreatorNotice({ to: target.email, kind: 'approved', handle: input.handle });
    return { id: target.id, handle: input.handle };
  }),

  reject: adminProcedure.input(rejectCreatorSchema).mutation(async ({ ctx, input }) => {
    const actor = ctx.user;
    const application = await ctx.db.transaction(async (tx) => {
      const application = await lockPendingApplication(tx, input.applicationId);
      await tx
        .update(creatorApplication)
        .set({
          status: 'rejected',
          rejectionReason: input.reason,
          decidedByUserId: actor.id,
          decidedAt: new Date(),
        })
        .where(eq(creatorApplication.id, application.id));
      return application;
    });
    const [target] = await ctx.db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, application.userId));
    if (target) {
      void sendCreatorNotice({
        to: target.email,
        kind: 'rejected',
        handle: application.handle,
        reason: input.reason,
      });
    }
    return { id: application.id };
  }),

  /**
   * "Ajouter un créateur": grants the role to an account found by e-mail, with no application
   * (creator onboarded by the team, or re-granted after a revoke: former links are kept).
   * A pending application of that person is marked approved.
   */
  grant: adminProcedure.input(grantCreatorSchema).mutation(async ({ ctx, input }) => {
    const actor = ctx.user;
    const target = await ctx.db.transaction(async (tx) => {
      // Same lock order as `approve` (application, then account): no deadlock if two admins
      // approve and grant the same person at once.
      await tx
        .select({ id: creatorApplication.id })
        .from(creatorApplication)
        .where(
          and(
            eq(creatorApplication.userId, input.userId),
            eq(creatorApplication.status, 'pending'),
          ),
        )
        .for('update');
      const target = await activateCreator(
        tx,
        { userId: input.userId, handle: input.handle, confirmEmail: input.confirmEmail },
        actor,
      );
      await tx
        .update(creatorApplication)
        .set({ status: 'approved', decidedByUserId: actor.id, decidedAt: new Date() })
        .where(
          and(eq(creatorApplication.userId, target.id), eq(creatorApplication.status, 'pending')),
        );
      return target;
    });
    void sendCreatorNotice({ to: target.email, kind: 'approved', handle: input.handle });
    return { id: target.id, handle: input.handle };
  }),

  /** Revokes the role; the profile is kept, hidden, for a later grant. Admins stay admins. */
  revoke: adminProcedure.input(revokeCreatorSchema).mutation(async ({ ctx, input }) => {
    const actor = ctx.user;
    const result = await ctx.db.transaction(async (tx) => {
      const [target] = await tx
        .select(candidateColumns)
        .from(user)
        .where(eq(user.id, input.userId))
        .for('update');
      const [profile] = await tx
        .select({ handle: creatorProfile.handle })
        .from(creatorProfile)
        .where(and(eq(creatorProfile.userId, input.userId), isNull(creatorProfile.revokedAt)));
      if (!target || !profile) fail("Ce compte n'est pas créateur.");

      const now = new Date();
      await tx
        .update(creatorProfile)
        .set({ revokedAt: now, updatedAt: now })
        .where(eq(creatorProfile.userId, target.id));
      await tx
        .update(user)
        .set({ role: withoutRole(target.role, 'creator'), updatedAt: now })
        .where(eq(user.id, target.id));
      await tx.insert(adminRoleEvents).values({
        action: 'revoke',
        role: 'creator',
        targetUserId: target.id,
        targetEmail: target.email,
        actorUserId: actor.id,
        actorEmail: actor.email,
      });
      return { target, handle: profile.handle };
    });
    void sendCreatorNotice({ to: result.target.email, kind: 'revoked', handle: result.handle });
    return { id: result.target.id };
  }),
});
