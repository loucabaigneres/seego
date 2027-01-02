import {
  discoveryContent,
  discoverySessions,
  swipeDirectionEnum,
  swipes,
  trip,
} from '@seego/database';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, isNotNull, notExists, sql } from 'drizzle-orm';
import * as z from 'zod';
import { getAccessibleTrip, requireCallerIdentity } from '../lib/tripAccess.js';
import { recommendedUpdate } from '../lib/mobileVersion.js';
import { createTRPCRouter, protectedProcedure, publicProcedure, rateLimited } from './init.js';
import { adminRouter } from './routers/admin.js';
import { contactRouter } from './routers/contact.js';
import { discoveryRouter } from './routers/discovery.js';
import { geoRouter } from './routers/geo.js';
import { groupRouter } from './routers/group.js';
import { inspirationRouter } from './routers/inspiration.js';
import { itineraryRouter } from './routers/itinerary.js';
import { creatorRouter } from './routers/creator.js';
import { creatorsRouter } from './routers/creators.js';
import { creatorTripRouter } from './routers/creatorTrip.js';
import { onboardingRouter } from './routers/onboarding.js';
import { referralRouter } from './routers/referral.js';
import { userRouter } from './routers/user.js';
import { waitlistRouter } from './routers/waitlist.js';
import { tripFormSchema } from './schemas/trip.js';

export const appRouter = createTRPCRouter({
  /**
   * Called by the mobile app at launch: suggests an update when there is one worth it. Like every
   * procedure, it refuses the versions the API no longer supports, so a guest is told before filling
   * anything in. The log line shows which versions are still in use (no user data in it).
   */
  checkAppVersion: publicProcedure.query(({ ctx }) => {
    if (ctx.mobileApp) ctx.req.log.info({ mobileApp: ctx.mobileApp }, 'Mobile app launched');
    return { recommendedVersion: recommendedUpdate(ctx.mobileApp) };
  }),

  // Example route that requires authentication
  getMyProfile: protectedProcedure.query(async ({ ctx }) => {
    return {
      id: ctx.user.id,
      name: ctx.user.name,
      email: ctx.user.email,
    };
  }),

  getDiscoveryCards: publicProcedure
    .input(
      z.object({
        guestId: z.string().optional(),
        limit: z.number().min(1).max(20).default(5),
      }),
    )
    .query(async ({ ctx, input }) => {
      const identityId = ctx.user?.id ?? input.guestId;
      if (!identityId) return []; // If no user or guest ID is provided, return an empty array.

      const cards = await ctx.db
        .select()
        .from(discoveryContent)
        .where(
          and(
            eq(discoveryContent.isActive, true), // Only fetch active content
            notExists(
              ctx.db
                .select()
                .from(swipes)
                .where(
                  and(
                    eq(swipes.discoveryContentId, discoveryContent.id),
                    eq(swipes.userId, identityId), // Check if the user or guest has already swiped on this content
                  ),
                ),
            ),
          ),
        )
        .limit(input.limit);

      return cards;
    }),

  swipeContent: publicProcedure
    .input(
      z.object({
        guestId: z.string().optional(),
        contentId: z.uuid(),
        direction: z.enum(swipeDirectionEnum.enumValues),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const identityId = ctx.user?.id ?? input.guestId;
      if (!identityId) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Un identifiant utilisateur ou invité est requis pour effectuer un swipe.',
        });
      }

      await ctx.db
        .insert(swipes)
        .values({
          userId: identityId,
          discoveryContentId: input.contentId,
          direction: input.direction,
        })
        // Ensures that if a swipe already exists for this user and content, it won't create a duplicate entry. Instead, it will ignore the new swipe attempt.
        .onConflictDoNothing({ target: [swipes.userId, swipes.discoveryContentId] }); // Avoid duplicate swipes

      return { success: true };
    }),

  // Form routes (Arthur)
  submitTripConfiguration: publicProcedure
    .use(rateLimited('trip-write', 20))
    .input(tripFormSchema.extend({ tripId: z.uuid().optional() }))
    .mutation(async ({ ctx, input }) => {
      const values = {
        destination: input.destination,
        numberOfPeople: input.numberOfPeople,
        ages: input.ages,
        startDate: input.startDate,
        durationDays: input.durationDays,
        averagePrice: input.averagePrice as typeof trip.$inferInsert.averagePrice,
        // GDPR art. 9: no health or religious data from guests (no account, no consent).
        // null, not undefined: an update also clears a value saved before.
        dietaryRestrictions: ctx.user ? input.dietaryRestrictions : null,
        medicalConditions: ctx.user ? input.medicalConditions : null,
        // Drizzle's update skips undefined keys, so an omitted field keeps the quiz-seeded interests.
        interests: input.interests,
        intensity: input.intensity as typeof trip.$inferInsert.intensity,
      };

      // A tripId means this trip was already created by the swipe flow
      // (with liked places attached) — fill in the rest instead of forking a new one.
      if (input.tripId) {
        // The form holds the travellers' personal answers: only the owner fills it in,
        // not the other members of a group trip (same rule as `getTripConfiguration`).
        await getAccessibleTrip(ctx, input.tripId, { ownerOnly: true });

        const [updatedTrip] = await ctx.db
          .update(trip)
          .set(values)
          .where(eq(trip.id, input.tripId))
          .returning({ id: trip.id });

        if (!updatedTrip) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Voyage introuvable.' });
        }

        return { success: true, tripId: updatedTrip.id };
      }

      const userId = requireCallerIdentity(ctx);
      const [newTrip] = await ctx.db
        .insert(trip)
        .values({ userId, ...values, interests: input.interests ?? [], status: 'draft' })
        .returning({ id: trip.id });

      return {
        success: true,
        tripId: newTrip.id,
      };
    }),

  getTripConfiguration: publicProcedure
    .input(
      z.object({
        tripId: z.uuid("L'identifiant du voyage doit être un UUID valide."),
      }),
    )
    .query(async ({ ctx, input }) => {
      // The form holds the travellers' personal answers (ages, diet, medical conditions):
      // only the trip's owner reads them back, not the other members of a group trip.
      const { trip: currentTrip } = await getAccessibleTrip(ctx, input.tripId, { ownerOnly: true });
      // The budget typed before the swipe: the form does not ask for it again.
      const [lastBudget] = await ctx.db
        .select({ budgetEur: sql<number>`(${discoverySessions.constraints}->>'budgetEur')::int` })
        .from(discoverySessions)
        .where(
          and(
            eq(discoverySessions.tripId, currentTrip.id),
            isNotNull(sql`${discoverySessions.constraints}->>'budgetEur'`),
          ),
        )
        .orderBy(desc(discoverySessions.createdAt))
        .limit(1);

      return {
        id: currentTrip.id,
        destination: currentTrip.destination,
        startDate: currentTrip.startDate,
        durationDays: currentTrip.durationDays,
        numberOfPeople: currentTrip.numberOfPeople,
        ages: currentTrip.ages,
        intensity: currentTrip.intensity,
        averagePrice: currentTrip.averagePrice,
        interests: currentTrip.interests,
        dietaryRestrictions: currentTrip.dietaryRestrictions,
        medicalConditions: currentTrip.medicalConditions,
        /** Euros per person for the stay, typed before the swipe; null when not given. */
        budgetEur: lastBudget?.budgetEur ?? null,
      };
    }),

  // Feed and itinerary routers (Leo & Raphael)
  discovery: createTRPCRouter({
    ...discoveryRouter,
    ...itineraryRouter,
  }),

  group: groupRouter,
  user: userRouter,
  inspiration: inspirationRouter,
  onboarding: onboardingRouter,
  waitlist: waitlistRouter,
  creator: creatorRouter,
  creators: creatorsRouter,
  creatorTrip: creatorTripRouter,
  geo: geoRouter,
  referral: referralRouter,
  contact: contactRouter,
  admin: adminRouter,
});

export type AppRouter = typeof appRouter;
