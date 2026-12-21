import { discoverySessions, swipeReasons, userOnboarding } from '@seego/database';
import type { TRPCRouterRecord } from '@trpc/server';
import { TRPCError } from '@trpc/server';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { loadCatalog } from '../../lib/catalog.js';
import type { DiscoveryItem } from '../../lib/recommendation/catalogue.js';
import { writeDestinationTrip } from '../../lib/recommendation/destinationTrip.js';
import { MODEL_VERSION, playableCities } from '../../lib/recommendation/model.js';
import {
  advance,
  cleanConstraints,
  destinationFacts,
  exclusionsOf,
  loadSession,
  progressOf,
  proposals,
  recordSwipe,
  toCards,
  toQuiz,
  toSessionInput,
  tripPrefill,
} from '../../lib/recommendation/session.js';
import { writeDestinationSummary } from '../../lib/recommendation/summary.js';
import { discoveryContent, trip } from '../../lib/tables.js';
import { getAccessibleTrip, requireCallerIdentity } from '../../lib/tripAccess.js';
import { publicProcedure, rateLimited } from '../init.js';
import { constraintsInput, travelersInput, upcomingIds } from '../schemas/discovery.js';

/**
 * Swipe sessions: the constraints and travelers asked first, then each swipe chooses the next
 * card (Bayesian model, `lib/recommendation/model.ts`), until the result and the destination
 * saved into the trip.
 */
export const discoveryRouter = {
  /**
   * The countries and cities that can be picked before the swipe: those with places to swipe.
   * With the cost of a day there (per person, travel excluded) to warn about a budget too low.
   */
  destinations: publicProcedure.query(async ({ ctx }) => {
    const catalogue = await loadCatalog(ctx.db);
    const byCountry = new Map<
      string,
      { id: number; name: string; dailyCostEur: number | null }[]
    >();
    for (const city of playableCities(catalogue)) {
      const cities = byCountry.get(city.country) ?? [];
      cities.push({
        id: city.id,
        name: city.name,
        dailyCostEur: city.profile?.dailyCostEur ?? null,
      });
      byCountry.set(city.country, cities);
    }
    const byName = (a: string, b: string) => a.localeCompare(b, 'fr');
    return [...byCountry]
      .sort(([a], [b]) => byName(a, b))
      .map(([country, cities]) => ({
        country,
        cities: cities.sort((a, b) => byName(a.name, b.name)),
      }));
  }),

  /**
   * Starts a swipe session for a trip, with the constraints asked before the swipe, and returns
   * the first cards. The quiz answers of the trip, if any, give the model its head start.
   */
  start: publicProcedure
    .use(rateLimited('trip-write', 20))
    .input(
      z.object({
        tripId: z.string().uuid(),
        constraints: constraintsInput,
        /** Who travels and how: asked before the swipe since the trip form is gone from the flow. */
        travelers: travelersInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = requireCallerIdentity(ctx);
      const { trip: tripRow, isOwner } = await getAccessibleTrip(ctx, input.tripId);
      const catalogue = await loadCatalog(ctx.db);
      const constraints = cleanConstraints(input.constraints);

      // The destination picked on the home page must have places to swipe.
      if (constraints.country != null || constraints.cityId != null) {
        const scope = playableCities(catalogue).filter(
          (city) =>
            (constraints.cityId == null || city.id === constraints.cityId) &&
            (constraints.country == null || city.country === constraints.country),
        );
        if (scope.length === 0) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Cette destination ne fait pas partie du catalogue.',
          });
        }
        if (constraints.cityId != null) constraints.country = scope[0].country;
      }

      const [answers] = await ctx.db
        .select()
        .from(userOnboarding)
        .where(eq(userOnboarding.tripId, tripRow.id))
        .orderBy(desc(userOnboarding.createdAt))
        .limit(1);

      const [session] = await ctx.db
        .insert(discoverySessions)
        .values({
          tripId: tripRow.id,
          userId,
          constraints,
          quiz: toQuiz(answers),
          algoVersion: MODEL_VERSION,
        })
        .returning();

      // The answers fill in the trip the itinerary is built from. They are the latest the owner
      // gave (a new session after "Recommencer" may change them); other members only swipe.
      const prefill = isOwner ? tripPrefill(constraints, input.travelers, !!ctx.user) : {};
      if (isOwner) {
        if (Object.keys(prefill).length > 0) {
          await ctx.db
            .update(trip)
            .set({ ...prefill, updatedAt: new Date() })
            .where(eq(trip.id, tripRow.id));
        }
      }

      // The answers just given (owner), else the trip's: health and ages rule places out.
      const exclusions = exclusionsOf({
        medicalConditions:
          prefill.medicalConditions !== undefined
            ? prefill.medicalConditions
            : tripRow.medicalConditions,
        ages: prefill.ages ?? tripRow.ages,
      });
      const { state, picks } = advance(catalogue, toSessionInput(session, [], exclusions), [], 3);
      return {
        sessionId: session.id,
        cards: toCards(picks, catalogue.cards),
        progress: progressOf(state),
        relaxed: state.relaxed,
      };
    }),

  /** Records a swipe and returns the next card, chosen with it. */
  swipe: publicProcedure
    // Each call runs the model (about 2 000 draws): one swipe a second is already fast.
    .use(rateLimited('discovery-swipe', 120))
    .input(
      z.object({
        sessionId: z.string().uuid(),
        placeId: z.string().uuid(),
        liked: z.boolean(),
        /** A like the user insisted on: it weighs more in the model. Only with `liked`. */
        superLiked: z.boolean().default(false),
        viewDurationMs: z.number().int().nonnegative().max(3_600_000).nullable().default(null),
        detailOpened: z.boolean().default(false),
        reason: z.enum(swipeReasons).nullable().default(null),
        upcomingIds,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.superLiked && !input.liked) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Un super like est un like.' });
      }
      const { row, input: session, catalogue } = await loadSession(ctx, input.sessionId);
      if (row.endedAt) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cette session est terminée.' });
      }
      const place = catalogue.placeById.get(input.placeId);
      if (!place) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Ce lieu ne fait pas partie du jeu.' });
      }

      // Read again with the swipe, under a lock: a swipe sent just before is counted too.
      session.swipes = await recordSwipe(ctx.db, row, {
        placeId: place.id,
        cityId: place.cityId,
        liked: input.liked,
        superLiked: input.superLiked,
        viewDurationMs: input.viewDurationMs,
        detailOpened: input.detailOpened,
        reason: input.reason,
      });

      const { state, picks } = advance(catalogue, session, input.upcomingIds, 1);
      return { cards: toCards(picks, catalogue.cards), progress: progressOf(state) };
    }),

  /**
   * "Pas cette ville": the city is never shown nor proposed again in this session. Returns
   * `count` cards to replace the ones of that city still waiting in the deck.
   */
  vetoCity: publicProcedure
    .use(rateLimited('discovery-swipe', 120))
    .input(
      z.object({
        sessionId: z.string().uuid(),
        cityId: z.number().int(),
        upcomingIds,
        count: z.number().int().min(0).max(3),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { row, input: session, catalogue } = await loadSession(ctx, input.sessionId);
      if (row.endedAt) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cette session est terminée.' });
      }
      if (!catalogue.cityById.has(input.cityId)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Cette ville ne fait pas partie du jeu.',
        });
      }
      if (!session.vetoedCityIds.includes(input.cityId)) {
        await ctx.db
          .update(discoverySessions)
          .set({
            vetoedCityIds: sql`array_append(${discoverySessions.vetoedCityIds}, ${input.cityId})`,
          })
          .where(eq(discoverySessions.id, row.id));
        session.vetoedCityIds = [...session.vetoedCityIds, input.cityId];
      }
      const { state, picks } = advance(catalogue, session, input.upcomingIds, input.count);
      return { cards: toCards(picks, catalogue.cards), progress: progressOf(state) };
    }),

  /** The destination found so far and 2 alternatives, each with what explains it. */
  result: publicProcedure
    .input(z.object({ sessionId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const { row, input: session, catalogue } = await loadSession(ctx, input.sessionId);
      const { state } = advance(catalogue, session, [], 0);
      const items = catalogue.cards;
      const labelOf = (feature: string) => catalogue.labels.get(feature) ?? feature.split(':')[1];
      const destinations = proposals(catalogue, session, state).map((proposal) => {
        const city = catalogue.cityById.get(proposal.cityId)!;
        const liked = proposal.likedPlaceIds.flatMap((id) => items.get(id) ?? []);
        const card = (item: DiscoveryItem) => ({
          id: item.id,
          locationName: item.locationName,
          mainMediaUrl: item.mainMediaUrl,
          url: item.url,
          bookingUrl: item.bookingUrl,
        });
        // Hero: the city's own photo, else the photo of its best known activity.
        const famous = [...city.places]
          .filter((place) => place.category === 'activity')
          .sort((a, b) => (b.reviews ?? 0) - (a.reviews ?? 0))
          .map((place) => items.get(place.id)?.mainMediaUrl)
          .find(Boolean);
        const cached = row.summaries[String(city.id)];
        const { fingerprint } = destinationFacts(catalogue, session, state, proposal);
        return {
          cityId: city.id,
          city: city.name,
          country: city.country,
          probability: proposal.pBest,
          match: proposal.mean,
          tempHighC: proposal.tempHighC,
          tastes: proposal.tastes.map((taste) => ({ ...taste, label: labelOf(taste.feature) })),
          /**
           * "Pourquoi {ville}" if already written from the same facts; else null, and the app
           * asks `discovery.summary` for it.
           */
          summary: cached?.facts === fingerprint ? cached.text : null,
          heroImage: city.photoUrl ?? famous ?? liked.at(0)?.mainMediaUrl ?? null,
          likedHere: liked.slice(0, 8).map(card),
          /** Places not swiped yet that match the tastes: fills a city liked only once or twice. */
          suggested: proposal.suggestedPlaceIds
            .flatMap((id) => items.get(id) ?? [])
            .slice(0, 4)
            .map(card),
        };
      });
      const closestCity = state.closest && catalogue.cityById.get(state.closest.cityId);
      return {
        // ok: a destination holds enough of the likes (or the city picked has its tastes known);
        // undecided: none yet, the user can keep swiping or choose among the cities proposed.
        status:
          state.likeCount === 0 || destinations.length === 0
            ? ('not_enough' as const)
            : state.confirmedCityId !== null
              ? ('ok' as const)
              : ('undecided' as const),
        /** The city closest to being confirmed and the likes it still needs there. */
        toConfirm:
          state.confirmedCityId === null && state.closest && closestCity
            ? { city: closestCity.name, missingLikes: state.closest.missingLikes }
            : null,
        month: session.constraints.month,
        relaxed: state.relaxed,
        progress: progressOf(state),
        destinations,
      };
    }),

  /**
   * "Pourquoi {ville}" of a proposed destination, written by the AI model for this user's tastes
   * and kept in the session while its facts stay the same. Falls back to a text built by code
   * (not kept). A mutation: it calls the AI model and writes, so it is never refetched on focus.
   */
  summary: publicProcedure
    .use(rateLimited('discovery-summary', 30))
    .input(z.object({ sessionId: z.string().uuid(), cityId: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const { row, input: session, catalogue } = await loadSession(ctx, input.sessionId);
      const { state } = advance(catalogue, session, [], 0);
      const proposal = proposals(catalogue, session, state).find((p) => p.cityId === input.cityId);
      if (!proposal) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Cette ville ne t’est pas proposée.' });
      }
      const key = String(input.cityId);
      const { facts, fingerprint } = destinationFacts(catalogue, session, state, proposal);
      const cached = row.summaries[key];
      if (cached?.facts === fingerprint) return { text: cached.text };

      const { text, generated } = await writeDestinationSummary(facts);
      if (generated) {
        const entry = JSON.stringify({ [key]: { facts: fingerprint, text } });
        await ctx.db
          .update(discoverySessions)
          .set({ summaries: sql`${discoverySessions.summaries} || ${entry}::jsonb` })
          .where(eq(discoverySessions.id, row.id));
      }
      return { text };
    }),

  /**
   * Saves the city the user chose among the 3 proposed as the trip's destination, with the
   * places liked there as activities, and closes the session.
   */
  saveDestination: publicProcedure
    .use(rateLimited('trip-write', 20))
    .input(z.object({ sessionId: z.string().uuid(), cityId: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const userId = requireCallerIdentity(ctx);
      const { row, input: session, catalogue } = await loadSession(ctx, input.sessionId);
      // The session's trip must still be the caller's (or a group trip they belong to).
      const { trip: tripRow } = await getAccessibleTrip(ctx, row.tripId);
      const { state } = advance(catalogue, session, [], 0);
      const proposal = proposals(catalogue, session, state).find((p) => p.cityId === input.cityId);
      const city = proposal ? catalogue.cityById.get(proposal.cityId) : undefined;
      if (!proposal || !city) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Cette ville ne fait pas partie des destinations proposées.',
        });
      }

      const likedRows = proposal.likedPlaceIds.length
        ? await ctx.db
            .select({
              id: discoveryContent.id,
              locationName: discoveryContent.locationName,
              coordinates: discoveryContent.coordinates,
            })
            .from(discoveryContent)
            .where(inArray(discoveryContent.id, proposal.likedPlaceIds))
        : [];
      // Activities in the order the places were liked.
      const rowById = new Map(likedRows.map((r) => [r.id, r]));
      const likedPlaces = proposal.likedPlaceIds.flatMap((id) => rowById.get(id) ?? []);

      const { tripId, activityCount } = await writeDestinationTrip(ctx.db, {
        targetTripId: tripRow.id,
        userId,
        city: city.name,
        likedPlaces,
      });
      await ctx.db
        .update(discoverySessions)
        .set({ chosenCityId: city.id, endedAt: new Date() })
        .where(eq(discoverySessions.id, row.id));

      return {
        tripId,
        destination: city.name,
        country: city.country,
        activityCount,
        /** False when the user kept another city than the first proposed. */
        keptFirst: proposals(catalogue, session, state)[0]?.cityId === city.id,
      };
    }),
} satisfies TRPCRouterRecord;
