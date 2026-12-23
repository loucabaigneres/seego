import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Context } from '../trpc/context.js';
import type { SaveStopInput } from '../trpc/schemas/creatorTrip.js';
import { normalizePlaceKey, resolveLocation } from './importedPlaces.js';
import { placeDetails, places } from './tables.js';

type Tx = Parameters<Parameters<Context['db']['transaction']>[0]>[0];

/**
 * What identifies a place in a link of one of the catalogue's sources, without language nor
 * tracking parameters. `key` ends with the character that closes it in a full address.
 * `null` for any other link, short links included (they would have to be followed).
 */
export function catalogueSource(url: string): { source: string; key: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const { hostname, pathname } = parsed;
  const isOn = (domain: string) => hostname === domain || hostname.endsWith(`.${domain}`);

  if (isOn('booking.com')) {
    // /hotel/it/artemisia-domus.fr.html
    const hotel = pathname.match(/^\/hotel\/([a-z]{2})\/([^/.]+)/);
    return hotel && { source: 'booking', key: `/hotel/${hotel[1]}/${hotel[2]}.` };
  }
  if (/(^|\.)yelp\.[a-z.]+$/.test(hostname)) {
    const business = pathname.match(/^\/biz\/([^/]+)/);
    return business && { source: 'yelp', key: `/biz/${business[1]}?` };
  }
  if (/(^|\.)getyourguide\.[a-z.]+$/.test(hostname)) {
    // The number alone identifies the activity, the words before it are translated.
    const activity = pathname.match(/-t(\d+)\/?$/);
    return activity && { source: 'getyourguide', key: `-t${activity[1]}/` };
  }
  if (isOn('guide.michelin.com')) {
    const restaurant = pathname.match(/\/restaurant\/([^/]+)/);
    return restaurant && { source: 'michelin', key: `/restaurant/${restaurant[1]}/` };
  }
  return null;
}

async function findCataloguePlace(tx: Tx, links: SaveStopInput['links']) {
  for (const { url } of links) {
    const found = catalogueSource(url);
    if (!found) continue;
    const end = found.key.slice(-1);
    const [place] = await tx
      .select({ id: places.id, name: places.name })
      .from(places)
      .where(
        and(
          isNull(places.ownerUserId),
          eq(places.isActive, true),
          eq(places.source, found.source),
          // The end is added to addresses that stop right after the key.
          sql`strpos(${places.sourceUrl} || ${end}::text, ${found.key}::text) > 0`,
        ),
      )
      .limit(1);
    if (place) return place;
  }
  return null;
}

/**
 * The place of a creator's stop: the catalogue's when a link leads to it (its name and address
 * then win), else a place of their own. That one is found again by position and name: renaming
 * a stop makes another place, so the other stops that share it do not change. `null` when there
 * is neither.
 */
export async function resolveStopPlace(
  tx: Tx,
  userId: string,
  { type, name, location, links }: Pick<SaveStopInput, 'type' | 'name' | 'location' | 'links'>,
): Promise<{ id: string; name: string; isCatalogue: boolean } | null> {
  const known = await findCataloguePlace(tx, links);
  if (known) return { ...known, isCatalogue: true };
  if (!location) return null;

  const { address, city, country, lat, lng } = location;
  // A name without any Latin letter or digit has an empty normalised key: keep it as typed.
  const key = normalizePlaceKey(name, null) === '|' ? name : normalizePlaceKey(name, null);
  const sourceUrl = `creator:${userId}:${lat.toFixed(5)},${lng.toFixed(5)}|${key}`;
  const resolved = await resolveLocation(tx, city, country);
  const [created] = await tx
    .insert(places)
    .values({
      category: type,
      ownerUserId: userId,
      cityId: resolved.cityId,
      name,
      address,
      lat,
      lng,
      source: 'creator',
      sourceUrl,
      isActive: false,
    })
    // Same place: only its spelling (case, accents) can differ, the last one typed is kept.
    .onConflictDoUpdate({
      target: places.sourceUrl,
      set: { name, address, updatedAt: new Date() },
    })
    .returning({ id: places.id });
  await tx
    .insert(placeDetails)
    .values({
      placeId: created.id,
      details: resolved.location ? { location: resolved.location } : null,
    })
    .onConflictDoNothing();
  return { id: created.id, name, isCatalogue: false };
}
