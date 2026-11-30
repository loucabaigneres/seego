import { trip, userOnboarding } from '@seego/database';
import { z } from 'zod';
import { parseGuestId, requireCallerIdentity } from '../../lib/tripAccess.js';
import { createTRPCRouter, publicProcedure } from '../init.js';
import { submitOnboardingSchema } from '../schemas/onboarding.js';

export const onboardingRouter = createTRPCRouter({
  startDirectTrip: publicProcedure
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

  submit: publicProcedure.input(submitOnboardingSchema).mutation(async ({ ctx, input }) => {
    const targetUserId = requireCallerIdentity({
      user: ctx.user,
      guestId: parseGuestId(input.guestId) ?? ctx.guestId,
    });

    const [newTrip] = await ctx.db
      .insert(trip)
      .values({
        userId: targetUserId,
        status: 'draft',
        interests: input.vibes,
      })
      .returning({ id: trip.id });

    await ctx.db.insert(userOnboarding).values({
      tripId: newTrip.id,
      userId: ctx.user?.id ?? null,
      landscapes: input.landscapes,
      vibes: input.vibes,
      travelWith: input.travelWith,
      climates: input.climates,
    });

    return {
      success: true,
      tripId: newTrip.id,
    };
  }),
});
