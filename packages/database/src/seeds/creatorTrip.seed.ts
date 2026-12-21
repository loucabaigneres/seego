/* eslint-disable no-console */

import { and, eq, isNull } from 'drizzle-orm';
import { cities, places } from '../schemas/catalogue.js';
import {
  creatorProfile,
  creatorTrip,
  creatorTripDay,
  creatorTripLink,
  creatorTripMedia,
  creatorTripStop,
} from '../schemas/creator.js';

type Db = ReturnType<typeof import('../index.js').createClient>;

const STOPS_PER_DAY = 2;

/**
 * Dev trips for the first active creator, on places of the catalogue. Needs a creator
 * (approved from the admin app) and seeded places; skips when either is missing or when the
 * creator already has trips.
 */
export async function seedCreatorTrips(db: Db) {
  const [creator] = await db
    .select({ userId: creatorProfile.userId })
    .from(creatorProfile)
    .where(isNull(creatorProfile.revokedAt))
    .limit(1);
  if (!creator) {
    console.log('⏭️  Creator trips skipped: no creator profile (approve one from the admin app).');
    return;
  }

  const [existing] = await db
    .select({ id: creatorTrip.id })
    .from(creatorTrip)
    .where(eq(creatorTrip.creatorId, creator.userId))
    .limit(1);
  if (existing) {
    console.log('⏭️  Creator trips skipped: the creator already has trips.');
    return;
  }

  const catalogue = await db
    .select({ id: places.id, category: places.category, country: cities.country })
    .from(places)
    .innerJoin(cities, eq(places.cityId, cities.id))
    .where(and(eq(places.isActive, true), isNull(places.ownerUserId)))
    .limit(60);
  if (catalogue.length < STOPS_PER_DAY) {
    console.log('⏭️  Creator trips skipped: not enough places in the catalogue.');
    return;
  }

  const country = catalogue[0]!.country;
  const pool = catalogue.filter((p) => p.country === country);
  const usable = pool.length >= STOPS_PER_DAY ? pool : catalogue;

  const trips = [
    {
      title: 'Mes adresses testées, sans voiture',
      dayTitles: ['Arrivée', 'Centre historique', 'Bord de mer'],
      status: 'published' as const,
      draftStep: 5,
      priceCents: 500,
    },
    {
      title: 'Week-end gourmand',
      dayTitles: ['Marchés', 'Tables du soir'],
      status: 'draft' as const,
      draftStep: 3,
      priceCents: null,
    },
  ];

  await db.transaction(async (tx) => {
    let placeIndex = 0;
    for (const [tripIndex, t] of trips.entries()) {
      const now = new Date();
      const published = t.status === 'published';
      const [trip] = await tx
        .insert(creatorTrip)
        .values({
          creatorId: creator.userId,
          title: t.title,
          country,
          durationDays: t.dayTitles.length,
          budgetPerPersonCents: 85000,
          bestPeriod: 'Mai à juin',
          transports: ['train', 'walk'],
          features: ['vegetarian'],
          featuresNote: 'Options végétariennes partout',
          shortDescription: 'Mon itinéraire exact, avec mes adresses testées.',
          priceCents: t.priceCents,
          status: t.status,
          draftStep: t.draftStep,
          firstPublishedAt: published ? now : null,
          publishedAt: published ? now : null,
        })
        .returning({ id: creatorTrip.id });

      const media = await tx
        .insert(creatorTripMedia)
        .values(
          [0, 1].map((position) => ({
            tripId: trip!.id,
            objectKey: `seed/creator-trip-${tripIndex}-${position}.jpg`,
            type: 'photo' as const,
            position,
            isCover: position === 0,
            width: 1080,
            height: 1350,
            status: 'ready' as const,
          })),
        )
        .returning({ id: creatorTripMedia.id });

      const days = await tx
        .insert(creatorTripDay)
        .values(
          t.dayTitles.map((title, i) => ({
            tripId: trip!.id,
            dayNumber: i + 1,
            title,
            isFree: i === 0,
          })),
        )
        .returning({ id: creatorTripDay.id });

      for (const day of days) {
        const stops = await tx
          .insert(creatorTripStop)
          .values(
            Array.from({ length: STOPS_PER_DAY }, (_, position) => {
              const place = usable[placeIndex++ % usable.length]!;
              return {
                dayId: day.id,
                position,
                type: place.category,
                placeId: place.id,
                startTime: position === 0 ? '10:00' : '13:00',
                durationMin: 90,
                priceCents: 1000,
                tip: 'Arrive tôt pour éviter la file.',
                photoMediaId: position === 0 ? media[1]!.id : null,
              };
            }),
          )
          .returning({ id: creatorTripStop.id });

        await tx.insert(creatorTripLink).values(
          stops.map((stop) => ({
            stopId: stop.id,
            url: 'https://maps.google.com/',
            type: 'google_maps' as const,
          })),
        );
      }
    }
  });

  console.log(`✅ Seeded ${trips.length} creator trips.`);
}
