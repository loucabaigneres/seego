import { trip, userOnboarding } from '@seego/database';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { parseGuestId, requireCallerIdentity } from '../../lib/tripAccess.js';
import { createTRPCRouter, publicProcedure, rateLimited } from '../init.js';
import { submitOnboardingSchema } from '../schemas/onboarding.js';

export const onboardingRouter = createTRPCRouter({
  startDirectTrip: publicProcedure
    .use(rateLimited('trip-write', 20))
    .input(
      z
        .object({
          guestId: z.string().optional(),
        })
        .optional(),
    )
    .mutation(async ({ ctx, input }) => {
      const targetUserId = requireCallerIdentity({
        user: ctx.user,
        guestId: parseGuestId(input?.guestId) ?? ctx.guestId,
      });

      const [newTrip] = await ctx.db
        .insert(trip)
        .values({
          userId: targetUserId,
          status: 'draft',
        })
        .returning({ id: trip.id });

      return {
        tripId: newTrip.id,
      };
    }),

  submit: publicProcedure
    .use(rateLimited('trip-write', 20))
    .input(submitOnboardingSchema)
    .mutation(async ({ ctx, input }) => {
      const targetUserId = requireCallerIdentity({
        user: ctx.user,
        guestId: parseGuestId(input.guestId) ?? ctx.guestId,
      });

      let tripId: string;
      if (input.tripId) {
        const existing = await ctx.db.query.trip.findFirst({
          where: (t, { and, eq, isNull }) => and(eq(t.id, input.tripId!), isNull(t.deletedAt)),
          columns: { userId: true },
        });
        if (!existing) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Voyage introuvable.' });
        }
        if (!ctx.user || existing.userId !== ctx.user.id) {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Action non autorisée.' });
        }
        await ctx.db
          .update(trip)
          .set({ interests: input.vibes, updatedAt: new Date() })
          .where(eq(trip.id, input.tripId));
        tripId = input.tripId;
      } else {
        const [newTrip] = await ctx.db
          .insert(trip)
          .values({
            userId: targetUserId,
            status: 'draft',
            interests: input.vibes,
          })
          .returning({ id: trip.id });
        tripId = newTrip.id;
      }

      await ctx.db.insert(userOnboarding).values({
        tripId,
        userId: ctx.user?.id ?? null,
        landscapes: input.landscapes,
        vibes: input.vibes,
        travelWith: input.travelWith,
        climates: input.climates,
      });

      return {
        success: true,
        tripId,
      };
    }),
});
