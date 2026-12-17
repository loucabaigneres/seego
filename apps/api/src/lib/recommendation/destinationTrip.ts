import { eq } from 'drizzle-orm';
import type { Context } from '../../trpc/context.js';
import { DEFAULT_GROUP_TRIP_TITLE } from '../../trpc/routers/group.js';
import { activity, trip, tripDay } from '../tables.js';

/**
 * Title of a trip regenerated from swipes: "Voyage à <city>", unless the user named it.
 * A title is ours (so replaceable) when empty, the unnamed group default, or the
 * "Voyage à <destination>" we wrote last time.
 */
export function regeneratedTripTitle(
  current: { title: string | null; destination: string | null },
  city: string,
): string {
  const title = current.title?.trim();
  const isAuto =
    !title || title === DEFAULT_GROUP_TRIP_TITLE || title === `Voyage à ${current.destination}`;
  return isAuto ? `Voyage à ${city}` : title;
}

export interface LikedPlaceRow {
  id: string;
  locationName: string | null;
  coordinates: string | null;
}

/**
 * Writes the destination into the trip (or a new draft trip), with the liked places of that city
 * as activities of day 0. One transaction: a crash midway must not leave the trip without its
 * liked places (old day 0 deleted, new one not created).
 */
export async function writeDestinationTrip(
  db: Context['db'],
  {
    targetTripId,
    userId,
    city,
    likedPlaces,
  }: {
    targetTripId: string | undefined;
    userId: string;
    city: string;
    likedPlaces: LikedPlaceRow[];
  },
): Promise<{ tripId: string; activityCount: number }> {
  return db.transaction(async (tx) => {
    let tripId = targetTripId;

    if (tripId) {
      const current = await tx.query.trip.findFirst({
        where: (t, { eq }) => eq(t.id, tripId!),
        columns: { title: true, destination: true },
      });
      // Mise à jour du voyage (conserve isGroup, inviteCode et un titre choisi)
      await tx
        .update(trip)
        .set({
          title: regeneratedTripTitle(current ?? { title: null, destination: null }, city),
          destination: city,
          status: 'draft',
          updatedAt: new Date(),
        })
        .where(eq(trip.id, tripId));

      // Nettoyage de l'ancien jour 0 pour éviter les doublons
      const existingDay0 = await tx.query.tripDay.findFirst({
        where: (td, { and, eq }) => and(eq(td.tripId, tripId!), eq(td.dayIndex, 0)),
      });
      if (existingDay0) {
        // Its liked places first: they reference the day (foreign key).
        await tx.delete(activity).where(eq(activity.tripDayId, existingDay0.id));
        await tx.delete(tripDay).where(eq(tripDay.id, existingDay0.id));
      }
    } else {
      const [createdTrip] = await tx
        .insert(trip)
        .values({ userId, title: `Voyage à ${city}`, destination: city, status: 'draft' })
        .returning({ id: trip.id });
      tripId = createdTrip.id;
    }

    // A single day to hold the liked places.
    const [day] = await tx
      .insert(tripDay)
      .values({ tripId, dayIndex: 0, summary: `Lieux likés à ${city}` })
      .returning({ id: tripDay.id });

    const activityValues = likedPlaces.map((place, index) => ({
      tripDayId: day.id,
      discoveryContentId: place.id,
      title: place.locationName ?? 'Lieu',
      locationName: place.locationName,
      coordinates: place.coordinates,
      orderIndex: index,
    }));
    if (activityValues.length > 0) await tx.insert(activity).values(activityValues);

    return { tripId, activityCount: activityValues.length };
  });
}
