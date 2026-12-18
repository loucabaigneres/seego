import { z } from 'zod';
import { claimReferral } from '../../lib/referral.js';
import { createTRPCRouter, protectedProcedure, rateLimited } from '../init.js';

/** `referral.*`: the waitlist referral links (`app.seego.fr/?ref=<code>`). */
export const referralRouter = createTRPCRouter({
  /**
   * Credits the waitlist member whose link brought the signed-in user. Called by the web app
   * once after sign-up; only a recent account counts, and only once.
   */
  claim: protectedProcedure
    .use(rateLimited('referral', 10))
    .input(z.object({ code: z.string().trim().min(1).max(32) }))
    .mutation(async ({ ctx, input }) => ({
      result: await claimReferral(ctx.db, ctx.user.id, input.code),
    })),
});
