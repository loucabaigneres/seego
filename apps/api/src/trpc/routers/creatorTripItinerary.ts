import {
  cities,
  creatorTrip,
  creatorTripDay,
  creatorTripLink,
  creatorTripMedia,
  creatorTripStop,
  placeDetails,
  places,
} from '@seego/database';
import { and, asc, count, eq, gt, inArray, max, sql } from 'drizzle-orm';
import { resolveStopPlace } from '../../lib/creatorPlaces.js';
import { createTRPCRouter, creatorProcedure, rateLimited } from '../init.js';
import {
  MAX_STOPS_PER_DAY,
  reorderStopsSchema,
  saveDaySchema,
  saveStopSchema,
  stopIdSchema,
} from '../schemas/creatorTrip.js';
import { badRequest, lockOwnDraft, notFound, type Db, type Tx } from './creatorTripLock.js';

type Trip = { id: string; durationDays: number };

/** Every day of the trip, 1 to `durationDays`, with its stops in order. */
export async function loadDays(db: Db, trip: Trip) {
  const [rows, stops, links] = await Promise.all([
    db
      .select({
        dayNumber: creatorTripDay.dayNumber,
        title: creatorTripDay.title,
        isFree: creatorTripDay.isFree,
      })
      .from(creatorTripDay)
      .where(eq(creatorTripDay.tripId, trip.id)),
    db
      .select({
        id: creatorTripStop.id,
        dayNumber: creatorTripDay.dayNumber,
        type: creatorTripStop.type,
        startTime: creatorTripStop.startTime,
        durationMin: creatorTripStop.durationMin,
        priceCents: creatorTripStop.priceCents,
        tip: creatorTripStop.tip,
        features: creatorTripStop.features,
        photoMediaId: creatorTripStop.photoMediaId,
        name: places.name,
        ownerUserId: places.ownerUserId,
        address: places.address,
        lat: places.lat,
        lng: places.lng,
        city: cities.name,
        country: cities.country,
        details: placeDetails.details,
      })
      .from(creatorTripStop)
      .innerJoin(creatorTripDay, eq(creatorTripDay.id, creatorTripStop.dayId))
      .innerJoin(places, eq(places.id, creatorTripStop.placeId))
      .leftJoin(cities, eq(cities.id, places.cityId))
      .leftJoin(placeDetails, eq(placeDetails.placeId, places.id))
      .where(eq(creatorTripDay.tripId, trip.id))
      .orderBy(asc(creatorTripStop.position)),
    db
      .select({
        stopId: creatorTripLink.stopId,
        url: creatorTripLink.url,
        type: creatorTripLink.type,
        isAffiliate: creatorTripLink.isAffiliate,
      })
      .from(creatorTripLink)
      .innerJoin(creatorTripStop, eq(creatorTripStop.id, creatorTripLink.stopId))
      .innerJoin(creatorTripDay, eq(creatorTripDay.id, creatorTripStop.dayId))
      .where(eq(creatorTripDay.tripId, trip.id))
      .orderBy(asc(creatorTripLink.position)),
  ]);

  return Array.from({ length: trip.durationDays }, (_, i) => {
    const dayNumber = i + 1;
    const row = rows.find((day) => day.dayNumber === dayNumber);
    return {
      dayNumber,
      title: row?.title ?? null,
      isFree: row?.isFree ?? false,
      stops: stops
        .filter((stop) => stop.dayNumber === dayNumber)
        .map(({ ownerUserId, address, lat, lng, city, country, details, startTime, ...stop }) => ({
          ...stop,
          startTime: startTime?.slice(0, 5) ?? null, // Postgres adds the seconds
          /** A place of Seego's catalogue: the creator can neither rename nor move it. */
          isCatalogue: ownerUserId === null,
          location: {
            address,
            lat,
            lng,
            city: city ?? details?.location?.city ?? null,
            country: country ?? details?.location?.country ?? null,
          },
          links: links
            .filter((link) => link.stopId === stop.id)
            .map(({ url, type, isAffiliate }) => ({ url, type, isAffiliate })),
        })),
    };
  });
}

/** Removes the days past the end of the trip; refuses when one of them holds a stop. */
export async function dropDaysAfter(tx: Tx, tripId: string, durationDays: number) {
  const beyond = and(eq(creatorTripDay.tripId, tripId), gt(creatorTripDay.dayNumber, durationDays));
  const [filled] = await tx
    .select({ dayNumber: creatorTripDay.dayNumber })
    .from(creatorTripDay)
    .innerJoin(creatorTripStop, eq(creatorTripStop.dayId, creatorTripDay.id))
    .where(beyond)
    .orderBy(asc(creatorTripDay.dayNumber))
    .limit(1);
  if (filled)
    return badRequest(
      `Le jour ${filled.dayNumber} contient des étapes. Supprime-les ou change-les de jour avant de raccourcir le voyage.`,
    );
  await tx.delete(creatorTripDay).where(beyond);
}

/** The day's row, created on its first write: a day left empty may have none. */
async function ensureDay(tx: Tx, trip: Trip, dayNumber: number) {
  if (dayNumber > trip.durationDays) return badRequest('Ce jour ne fait plus partie du voyage.');
  await tx.insert(creatorTripDay).values({ tripId: trip.id, dayNumber }).onConflictDoNothing();
  const [day] = await tx
    .select({ id: creatorTripDay.id })
    .from(creatorTripDay)
    .where(and(eq(creatorTripDay.tripId, trip.id), eq(creatorTripDay.dayNumber, dayNumber)));
  return day.id;
}

/** A stop of this trip (already checked to be the caller's). */
async function findStop(tx: Tx, tripId: string, stopId: string) {
  const [stop] = await tx
    .select({ id: creatorTripStop.id, dayId: creatorTripStop.dayId })
    .from(creatorTripStop)
    .innerJoin(creatorTripDay, eq(creatorTripDay.id, creatorTripStop.dayId))
    .where(and(eq(creatorTripStop.id, stopId), eq(creatorTripDay.tripId, tripId)));
  return stop ?? notFound('Étape introuvable.');
}

/** Position after the last stop of a day; refuses a full day. */
async function nextPosition(tx: Tx, dayId: string) {
  const [day] = await tx
    .select({ total: count(), last: max(creatorTripStop.position) })
    .from(creatorTripStop)
    .where(eq(creatorTripStop.dayId, dayId));
  if (day.total >= MAX_STOPS_PER_DAY)
    return badRequest(`Pas plus de ${MAX_STOPS_PER_DAY} étapes par jour.`);
  return (day.last ?? -1) + 1;
}

/** The photo of a stop is one of the trip's own uploaded photos. */
async function checkStopPhoto(tx: Tx, tripId: string, mediaId: string) {
  const [photo] = await tx
    .select({ id: creatorTripMedia.id })
    .from(creatorTripMedia)
    .where(
      and(
        eq(creatorTripMedia.id, mediaId),
        eq(creatorTripMedia.tripId, tripId),
        eq(creatorTripMedia.type, 'photo'),
        eq(creatorTripMedia.status, 'ready'),
      ),
    );
  if (!photo) return badRequest('Cette photo ne fait plus partie du voyage. Choisis-en une autre.');
}

/** Drafts are listed by last change. */
const touch = (tx: Tx, tripId: string) =>
  tx.update(creatorTrip).set({ updatedAt: new Date() }).where(eq(creatorTrip.id, tripId));

/** `creatorTrip.itinerary.*`: the days of a draft and their stops. */
export const itineraryRouter = createTRPCRouter({
  /** City or title of a day. */
  saveDay: creatorProcedure
    .use(rateLimited('creatorTripDay', 60))
    .input(saveDaySchema)
    .mutation(async ({ ctx, input }) => {
      await ctx.db.transaction(async (tx) => {
        const trip = await lockOwnDraft(tx, ctx.user.id, input.tripId);
        const dayId = await ensureDay(tx, trip, input.dayNumber);
        await tx
          .update(creatorTripDay)
          .set({ title: input.title })
          .where(eq(creatorTripDay.id, dayId));
        await touch(tx, trip.id);
      });
      return { ok: true };
    }),

  /** Adds a stop at the end of its day, or rewrites one; moved to another day, it goes last. */
  saveStop: creatorProcedure
    .use(rateLimited('creatorTripStop', 60))
    .input(saveStopSchema)
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const trip = await lockOwnDraft(tx, ctx.user.id, input.tripId);
        const current = input.stopId ? await findStop(tx, trip.id, input.stopId) : null;
        const dayId = await ensureDay(tx, trip, input.dayNumber);
        if (input.photoMediaId) await checkStopPhoto(tx, trip.id, input.photoMediaId);
        const place =
          (await resolveStopPlace(tx, ctx.user.id, input)) ??
          badRequest('Choisis l’adresse de l’étape dans la liste.');

        const values = {
          type: input.type,
          placeId: place.id,
          startTime: input.startTime,
          durationMin: input.durationMin,
          priceCents: input.priceCents,
          tip: input.tip,
          features: input.features,
          photoMediaId: input.photoMediaId,
        };
        let stopId: string;
        if (current) {
          stopId = current.id;
          const move =
            current.dayId === dayId ? {} : { dayId, position: await nextPosition(tx, dayId) };
          await tx
            .update(creatorTripStop)
            .set({ ...values, ...move })
            .where(eq(creatorTripStop.id, stopId));
          await tx.delete(creatorTripLink).where(eq(creatorTripLink.stopId, stopId));
        } else {
          const [created] = await tx
            .insert(creatorTripStop)
            .values({ ...values, dayId, position: await nextPosition(tx, dayId) })
            .returning({ id: creatorTripStop.id });
          stopId = created.id;
        }
        if (input.links.length > 0)
          await tx
            .insert(creatorTripLink)
            .values(input.links.map((link, position) => ({ ...link, stopId, position })));
        await touch(tx, trip.id);
        return { id: stopId, name: place.name, isCatalogue: place.isCatalogue };
      }),
    ),

  removeStop: creatorProcedure.input(stopIdSchema).mutation(async ({ ctx, input }) => {
    await ctx.db.transaction(async (tx) => {
      const trip = await lockOwnDraft(tx, ctx.user.id, input.tripId);
      const stop = await findStop(tx, trip.id, input.stopId);
      await tx.delete(creatorTripStop).where(eq(creatorTripStop.id, stop.id));
      await touch(tx, trip.id);
    });
    return { id: input.stopId };
  }),

  /** New order of every stop of a day. */
  reorderStops: creatorProcedure.input(reorderStopsSchema).mutation(async ({ ctx, input }) => {
    await ctx.db.transaction(async (tx) => {
      const trip = await lockOwnDraft(tx, ctx.user.id, input.tripId);
      const dayId = await ensureDay(tx, trip, input.dayNumber);
      const stops = await tx
        .select({ id: creatorTripStop.id })
        .from(creatorTripStop)
        .where(eq(creatorTripStop.dayId, dayId));
      const wanted = new Set(input.stopIds);
      if (
        wanted.size !== input.stopIds.length ||
        stops.length !== wanted.size ||
        !stops.every((stop) => wanted.has(stop.id))
      )
        return badRequest('Les étapes ont changé entre-temps. Recharge la page.');

      // Out of the way first: the unique (day, position) is checked row by row.
      await tx
        .update(creatorTripStop)
        .set({ position: sql`-1 - ${creatorTripStop.position}` })
        .where(inArray(creatorTripStop.id, input.stopIds));
      for (const [position, id] of input.stopIds.entries())
        await tx.update(creatorTripStop).set({ position }).where(eq(creatorTripStop.id, id));
      await touch(tx, trip.id);
    });
    return { ok: true };
  }),
});
