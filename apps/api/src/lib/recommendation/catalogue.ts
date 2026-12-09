import { type createClient, schema } from '@seego/database';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { isComfortAmenity } from './features.js';
import { buildCatalogue, type Catalogue, type ModelCategory, type ModelCity } from './model.js';

const { cities, cityProfiles, places, vocabulary } = schema;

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
};

/** Features of a catalogue place, as the model reads them. */
export function placeFeatures(
  place: {
    themes: string[];
    ambiance: string[];
    cuisines: string[];
    amenities: string[];
    hotelStyle: string | null;
    priceLevel: number | null;
  },
  citySettings: string[],
): string[] {
  return [
    ...place.themes.map((slug) => `theme:${slug}`),
    ...place.ambiance.map((slug) => `ambiance:${slug}`),
    ...place.cuisines.map((slug) => `cuisine:${slug}`),
    ...(place.hotelStyle ? [`hotel:${place.hotelStyle}`] : []),
    ...(place.priceLevel ? [`price:${place.priceLevel}`] : []),
    ...place.amenities.filter((slug) => !isComfortAmenity(slug)).map((slug) => `loc:${slug}`),
    ...citySettings.map((setting) => `decor:${setting}`),
  ];
}

/** Reads the active catalogue (global places only) into the model's shape. */
export async function readModelCatalogue(db: Database): Promise<Catalogue> {
  const [cityRows, profileRows, vocabularyRows, placeRows] = await Promise.all([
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
  ]);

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
    if (!city) continue;
    city.places.push({
      id: row.id,
      cityId: city.id,
      category: row.category as ModelCategory,
      features: placeFeatures(row, city.profile?.settings ?? []),
      rating: row.rating === null ? null : Number(row.rating),
      reviews: row.ratingCount,
    });
  }
  const catalogue = buildCatalogue([...byCity.values()]);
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
const cache = new WeakMap<Database, { loadedAt: number; catalogue: Promise<Catalogue> }>();

/** The model catalogue, kept in memory a few minutes per database client. */
export function getModelCatalogue(db: Database): Promise<Catalogue> {
  const cached = cache.get(db);
  if (cached && Date.now() - cached.loadedAt < TTL_MS) return cached.catalogue;
  const catalogue = readModelCatalogue(db);
  cache.set(db, { loadedAt: Date.now(), catalogue });
  catalogue.catch(() => cache.delete(db));
  return catalogue;
}
