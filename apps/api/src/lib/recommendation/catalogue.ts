import { type createClient, type DiscoveryTags, schema } from '@seego/database';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { isComfortAmenity } from './features.js';
import { buildCatalogue, type Catalogue, type ModelCategory, type ModelCity } from './model.js';

const { cities, cityProfiles, discoveryContent, places, vocabulary } = schema;

/** A place as the apps render it (a card of the deck, a place of the itinerary). */
export interface DiscoveryItem {
  id: string;
  locationName: string | null;
  url: string;
  mainMediaUrl: string;
  carousselUrls: string[] | null;
  description: string | null;
  country: string | null;
  city: string | null;
  coordinates: string | null;
  tags: DiscoveryTags | null;
}

/** The model's catalogue and the cards of the same load: a place picked always has its card. */
export interface ModelCatalogue extends Catalogue {
  /** Every active place by id, the users' imported ones and other categories included. */
  cards: Map<string, DiscoveryItem>;
}

type Database = ReturnType<typeof createClient>;

const MODEL_CATEGORIES: ModelCategory[] = ['hotel', 'restaurant', 'activity'];

/** Feature prefix → vocabulary kind of its labels. */
const VOCABULARY_KIND: Record<string, string> = {
  theme: 'theme',
  ambiance: 'ambiance',
  cuisine: 'cuisine',
  hotel: 'hotel_style',
  loc: 'amenity',
};

const FIXED_LABELS: Record<string, string> = {
  'decor:city': 'Ville',
  'decor:coast': 'Bord de mer',
  'decor:nature': 'Nature',
  'decor:countryside': 'Campagne',
  'price:1': 'Petits prix',
  'price:2': 'Prix doux',
  'price:3': 'Haut de gamme',
  'price:4': 'Luxe',
  'effort:detente': 'Détente',
  'effort:modere': 'Un peu d’effort',
  'effort:sportif': 'Sportif',
  'moment:matin': 'Le matin',
  'moment:apres-midi': 'L’après-midi',
  'moment:coucher-soleil': 'Coucher de soleil',
  'moment:soiree': 'En soirée',
  'moment:journee': 'À la journée',
  'duree:courte': 'Activités courtes',
  'duree:demi-journee': 'Demi-journées',
  'duree:journee': 'Journées entières',
  'guide:guide': 'Visites guidées',
  'guide:moniteur': 'Avec moniteur',
  'guide:capitaine': 'En bateau avec capitaine',
  'guide:chauffeur': 'Avec chauffeur',
  'guide:hote': 'Chez l’habitant',
  'groupe:petit': 'Petits groupes',
  'repas:inclus': 'Repas compris',
  'standing:simple': 'Hôtels simples',
  'standing:confort': 'Hôtels 4 étoiles',
  'standing:luxe': 'Hôtels 5 étoiles',
  'plage:a-pied': 'Plage à pied',
  'piscine:exterieure': 'Piscine extérieure',
};

/** The detailed columns of a place that say something about a traveller's taste. */
export interface PlaceDetailColumns {
  physicalLevel: string | null;
  timeOfDay: string[];
  durationMin: number | null;
  guideType: string | null;
  smallGroup: boolean | null;
  foodIncluded: boolean | null;
  stars: number | null;
  beachDistanceM: number | null;
  poolType: string | null;
}

/** A beach this close is reached on foot. */
const BEACH_ON_FOOT_M = 400;

/**
 * Features read from the detailed columns: effort, time of day, length, guiding, meal included,
 * hotel standing, beach, pool. "Flexible" says nothing and is left out; a boolean only counts
 * when true (null is unknown, false is common).
 *
 * Simulated on the real catalogue (60 sessions per persona), first proposal right:
 * personas of a city or a known taste 41.5 % -> 40.0 %, personas of a taste only these columns
 * describe (sporty, sunset, family with a pool…) 9.2 % -> 11.4 %, right city in the top 3
 * 36.4 % -> 39.0 %. Left out because they lowered the first: who a place suits (`good_for`,
 * on every place and alike from a city to another), indoor or outdoor, and the restaurant
 * columns (meals, terrace, noise): with them, 37.2 % for the first personas.
 */
export function detailFeatures(place: PlaceDetailColumns): string[] {
  const features: string[] = [];
  if (place.physicalLevel) features.push(`effort:${place.physicalLevel}`);
  for (const moment of place.timeOfDay) {
    if (moment !== 'flexible') features.push(`moment:${moment}`);
  }
  if (place.durationMin !== null) {
    features.push(
      place.durationMin <= 150
        ? 'duree:courte'
        : place.durationMin <= 300
          ? 'duree:demi-journee'
          : 'duree:journee',
    );
  }
  if (place.guideType) features.push(`guide:${place.guideType}`);
  if (place.smallGroup) features.push('groupe:petit');
  if (place.foodIncluded) features.push('repas:inclus');
  if (place.stars !== null) {
    features.push(
      place.stars >= 5
        ? 'standing:luxe'
        : place.stars === 4
          ? 'standing:confort'
          : 'standing:simple',
    );
  }
  if (place.beachDistanceM !== null && place.beachDistanceM <= BEACH_ON_FOOT_M) {
    features.push('plage:a-pied');
  }
  if (place.poolType === 'exterieure') features.push('piscine:exterieure');
  return features;
}

/** Features of a catalogue place, as the model reads them. */
export function placeFeatures(
  place: {
    themes: string[];
    ambiance: string[];
    cuisines: string[];
    amenities: string[];
    hotelStyle: string | null;
    priceLevel: number | null;
  } & PlaceDetailColumns,
  citySettings: string[],
): string[] {
  return [
    ...detailFeatures(place),
    ...place.themes.map((slug) => `theme:${slug}`),
    ...place.ambiance.map((slug) => `ambiance:${slug}`),
    ...place.cuisines.map((slug) => `cuisine:${slug}`),
    ...(place.hotelStyle ? [`hotel:${place.hotelStyle}`] : []),
    ...(place.priceLevel ? [`price:${place.priceLevel}`] : []),
    ...place.amenities.filter((slug) => !isComfortAmenity(slug)).map((slug) => `loc:${slug}`),
    ...citySettings.map((setting) => `decor:${setting}`),
  ];
}

/** Reads the active catalogue (global places only) into the model's shape, with its cards. */
export async function readModelCatalogue(db: Database): Promise<ModelCatalogue> {
  const [cityRows, profileRows, vocabularyRows, placeRows, cardRows] = await Promise.all([
    db.select().from(cities),
    db.select().from(cityProfiles),
    db
      .select({ kind: vocabulary.kind, slug: vocabulary.slug, label: vocabulary.label })
      .from(vocabulary),
    db
      .select({
        id: places.id,
        cityId: places.cityId,
        category: places.category,
        themes: places.themes,
        ambiance: places.ambiance,
        cuisines: places.cuisines,
        amenities: places.amenities,
        hotelStyle: places.hotelStyle,
        priceLevel: places.priceLevel,
        physicalLevel: places.physicalLevel,
        timeOfDay: places.timeOfDay,
        durationMin: places.durationMin,
        guideType: places.guideType,
        smallGroup: places.smallGroup,
        foodIncluded: places.foodIncluded,
        stars: places.stars,
        beachDistanceM: places.beachDistanceM,
        poolType: places.poolType,
        wheelchairAccessible: places.wheelchairAccessible,
        notSuitableFor: places.notSuitableFor,
        minAge: places.minAge,
        rating: places.rating,
        ratingCount: places.ratingCount,
      })
      .from(places)
      .where(
        and(
          eq(places.isActive, true),
          isNull(places.ownerUserId),
          isNotNull(places.cityId),
          inArray(places.category, MODEL_CATEGORIES),
        ),
      ),
    db
      .select({
        id: discoveryContent.id,
        locationName: discoveryContent.locationName,
        url: discoveryContent.url,
        mainMediaUrl: discoveryContent.mainMediaUrl,
        carousselUrls: discoveryContent.carousselUrls,
        description: discoveryContent.description,
        country: discoveryContent.country,
        city: discoveryContent.city,
        coordinates: discoveryContent.coordinates,
        tags: discoveryContent.tags,
      })
      .from(discoveryContent)
      .where(eq(discoveryContent.isActive, true)),
  ]);
  const cards = new Map<string, DiscoveryItem>(cardRows.map((row) => [row.id, row]));

  const profileOf = new Map(profileRows.map((row) => [row.cityId, row]));
  const byCity = new Map<number, ModelCity>();
  for (const row of cityRows) {
    const profile = profileOf.get(row.id);
    byCity.set(row.id, {
      id: row.id,
      name: row.name,
      country: row.country,
      profile: profile
        ? {
            settings: profile.settings,
            tempHighC: profile.tempHighC,
            seasonMonths: profile.seasonMonths,
            dailyCostEur: profile.dailyCostEur,
            travelHours: profile.travelHours,
          }
        : null,
      photoUrl: profile?.photoUrl ?? null,
      places: [],
    });
  }
  for (const row of placeRows) {
    const city = byCity.get(row.cityId!);
    // Read by another query: a place changed in between is left out rather than shown blank.
    if (!city || !cards.has(row.id)) continue;
    city.places.push({
      id: row.id,
      cityId: city.id,
      category: row.category as ModelCategory,
      features: placeFeatures(row, city.profile?.settings ?? []),
      rating: row.rating === null ? null : Number(row.rating),
      reviews: row.ratingCount,
      notSuitableFor: row.notSuitableFor,
      minAge: row.minAge,
      wheelchairAccessible: row.wheelchairAccessible,
    });
  }
  const unprofiled = [...byCity.values()].filter((c) => !c.profile && c.places.length > 0);
  if (unprofiled.length > 0) {
    console.warn(
      `[catalogue] cities without a profile, never swiped: ${unprofiled
        .map((c) => `${c.name} (${c.country})`)
        .join(', ')}`,
    );
  }
  const catalogue: ModelCatalogue = { ...buildCatalogue([...byCity.values()]), cards };
  const labelOf = new Map(vocabularyRows.map((row) => [`${row.kind}:${row.slug}`, row.label]));
  for (const feature of catalogue.rarity.keys()) {
    const [prefix, slug] = feature.split(':');
    const label =
      FIXED_LABELS[feature] ?? labelOf.get(`${VOCABULARY_KIND[prefix] ?? prefix}:${slug}`);
    if (label) catalogue.labels.set(feature, label);
  }
  return catalogue;
}

/** How long the catalogue stays in memory: it changes a few times a day at most. */
const TTL_MS = 5 * 60_000;
const cache = new WeakMap<Database, { loadedAt: number; catalogue: Promise<ModelCatalogue> }>();

/**
 * The model catalogue and its cards, kept in memory a few minutes per database client (tests
 * with their own client never share it). The only cache of the catalogue: the swipe, the result
 * and the itinerary all read this one load.
 */
export function getModelCatalogue(db: Database): Promise<ModelCatalogue> {
  const cached = cache.get(db);
  if (cached && Date.now() - cached.loadedAt < TTL_MS) return cached.catalogue;
  const catalogue = readModelCatalogue(db);
  cache.set(db, { loadedAt: Date.now(), catalogue });
  // A failed load must not stay cached, but a newer one that replaced it must.
  catalogue.catch(() => {
    if (cache.get(db)?.catalogue === catalogue) cache.delete(db);
  });
  return catalogue;
}
