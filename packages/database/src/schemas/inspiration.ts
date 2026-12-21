import { sql } from 'drizzle-orm';
import {
  boolean,
  jsonb,
  pgTable,
  pgView,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { platformEnum, processingStatus, swipeDirectionEnum } from '../enums.js';
import { places } from './catalogue.js';

export type DiscoveryTags = {
  category?: string;
  subcategory?: string[];
  [key: string]: unknown;
};

/** Catégories alignées sur le système d'itinéraire (remplacement par catégorie). */
export type PlaceCategory = 'restaurant' | 'hotel' | 'activité' | 'autre';

/**
 * Lieu extrait d'une publication par l'analyse IA. L'adresse est « best-effort » :
 * renseignée seulement quand le modèle la connaît avec une confiance raisonnable,
 * sinon on se contente de la ville / du pays.
 */
export type ExtractedPlace = {
  name: string;
  address: string | null;
  city: string | null;
  country: string | null;
  description: string | null;
  // Catégorie déduite par l'IA, pour rattacher le lieu au bon « bucket » de remplacement.
  category: PlaceCategory | null;
};

export const importedInspiration = pgTable('imported_inspiration', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  platform: platformEnum('platform').notNull(),
  originalUrl: text('original_url').notNull(),
  // Légende brute de la publication, telle que récupérée (ou collée à la main).
  description: text('description'),
  extracted_location: text('extracted_location').notNull(),
  extracted_tags: jsonb('extracted_tags').notNull(),
  aiReport: text('ai_report'),
  type: text('type').$type<PlaceCategory>(),
  city: text('city'),
  extractedPlaces: jsonb('extracted_places').$type<ExtractedPlace[]>(),
  status: processingStatus('status').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

/**
 * Ancienne table du catalogue, renommée par la migration 0008 et gardée en lecture seule
 * (un trigger refuse toute écriture) jusqu'à son archivage. On écrit dans `places` /
 * `place_details` (voir catalogue.ts et catalogue/write.ts).
 */
export const legacyDiscoveryContent = pgTable('legacy_discovery_content', {
  id: uuid('id').primaryKey().defaultRandom(),
  url: text('url').notNull().unique(),
  ownerUserId: text('owner_user_id'),
  mainMediaUrl: text('main_media_url').notNull(),
  carousselUrls: text('caroussel_urls').array(),
  locationName: text('location_name'),
  title: text('title'),
  description: text('description'),
  country: text('country'),
  city: text('city'),
  coordinates: text('coordinates'),
  tags: jsonb('tags').$type<DiscoveryTags>(),
  isActive: boolean('is_active').default(true),
});

/**
 * Vue en lecture seule : le catalogue (`places`, `cities`, `place_details`) présenté au
 * format de l'ancienne table `discovery_content`, pour que les lectures de l'app (cartes du swipe,
 * activités du voyage, itinéraire, remplacements) n'aient pas eu à changer avec la refonte du
 * catalogue. Gérée par drizzle-kit : modifier la requête ci-dessous puis lancer `db:generate`
 * produit une migration qui supprime et recrée la vue.
 */
export const discoveryContent = pgView('discovery_content', {
  id: uuid('id').notNull(),
  url: text('url').notNull(),
  // Lieu importé depuis une inspiration : rattaché à un utilisateur. `null` = catalogue
  // global. Les lignes importées restent `isActive=false` pour rester hors du feed de
  // découverte et de la génération d'itinéraire ; elles ne servent qu'au remplacement.
  ownerUserId: text('owner_user_id'),
  mainMediaUrl: text('main_media_url').notNull(),
  carousselUrls: text('caroussel_urls').array(),
  locationName: text('location_name'),
  title: text('title'),
  description: text('description'),
  country: text('country'),
  city: text('city'),
  coordinates: text('coordinates'),
  tags: jsonb('tags').$type<DiscoveryTags>(),
  isActive: boolean('is_active'),
  // Lien à ouvrir pour réserver : le lien partenaire (`places.affiliate_url`) s'il existe, sinon
  // `url`. `url` reste l'adresse du lieu, pour afficher son site (« Voir sur booking.com »).
  bookingUrl: text('booking_url').notNull(),
}).as(sql`
SELECT
  p."id",
  p."source_url" AS "url",
  p."owner_user_id",
  coalesce(p."main_photo", '') AS "main_media_url",
  CASE
    WHEN cardinality(p."photos") = 0 AND x.legacy->'caroussel_urls' = 'null'::jsonb THEN NULL
    ELSE p."photos"
  END AS "caroussel_urls",
  CASE
    WHEN x.legacy IS NOT NULL AND p."name" = coalesce(
      nullif(x.legacy->>'location_name', ''), nullif(x.legacy->>'title', ''), 'Lieu sans nom'
    ) THEN x.legacy->>'location_name'
    ELSE p."name"
  END AS "location_name",
  CASE
    WHEN x.legacy IS NOT NULL THEN x.legacy->>'title'
    WHEN p."owner_user_id" IS NOT NULL THEN p."name"
  END AS "title",
  p."short_description" AS "description",
  coalesce(c."country", pd."details"->'location'->>'country') AS "country",
  coalesce(c."name", pd."details"->'location'->>'city') AS "city",
  CASE
    -- Coordonnées d'origine illisibles, jamais corrigées : on rend le texte d'origine
    WHEN x.legacy->>'coordinates' IS NOT NULL AND x.point IS NULL
      AND p."lat" IS NULL AND p."lng" IS NULL THEN x.legacy->>'coordinates'
    -- Coordonnées inchangées : même texte qu'avant (zéros finaux compris)
    WHEN x.point IS NOT NULL AND x.point[1]::double precision = p."lng"
      AND x.point[2]::double precision = p."lat" THEN x.legacy->>'coordinates'
    WHEN p."lat" IS NOT NULL AND p."lng" IS NOT NULL THEN format('POINT(%s %s)', p."lng", p."lat")
  END AS "coordinates",
  CASE
    WHEN pd."source_tags" IS NOT NULL AND jsonb_typeof(pd."source_tags") <> 'object' THEN pd."source_tags"
    WHEN pd."source_tags" IS NULL AND p."category" = 'other' AND p."price_level" IS NULL
      AND NOT x.labelled THEN NULL
    ELSE coalesce(pd."source_tags", '{}'::jsonb)
      || CASE
           WHEN p."category" = 'other' THEN '{}'::jsonb
           ELSE jsonb_build_object(
             'category', CASE p."category" WHEN 'activity' THEN 'activité' ELSE p."category" END
           )
         END
      || CASE
           WHEN p."price_level" IS NULL THEN '{}'::jsonb
           ELSE jsonb_build_object('price', repeat('€', p."price_level"))
         END
      -- Une fois étiqueté par l'IA, un lieu expose ses valeurs de vocabulary
      || CASE
           WHEN x.labelled THEN jsonb_build_object('subcategory', to_jsonb(
             p."themes" || p."cuisines" || p."ambiance" || p."amenities"
             || array_remove(ARRAY[p."hotel_style"], NULL)
           ))
           ELSE '{}'::jsonb
         END
  END AS "tags",
  p."is_active",
  coalesce(p."affiliate_url", p."source_url") AS "booking_url"
FROM "places" p
LEFT JOIN "cities" c ON c."id" = p."city_id"
LEFT JOIN "place_details" pd ON pd."place_id" = p."id"
CROSS JOIN LATERAL (
  SELECT
    pd."details"->'legacy' AS legacy,
    regexp_match(
      pd."details"->'legacy'->>'coordinates',
      '^\\s*POINT\\s*\\(\\s*(-?[0-9]+(?:\\.[0-9]+)?(?:[eE][-+]?[0-9]+)?)\\s+(-?[0-9]+(?:\\.[0-9]+)?(?:[eE][-+]?[0-9]+)?)\\s*\\)\\s*$',
      'i'
    ) AS point,
    (cardinality(p."themes") + cardinality(p."cuisines") + cardinality(p."ambiance")
      + cardinality(p."amenities") > 0 OR p."hotel_style" IS NOT NULL) AS labelled
) x
`);

export const swipes = pgTable(
  'swipe',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').notNull(),
    // Pointe sur `places` (même id que l'ancien discovery_content)
    discoveryContentId: uuid('discovery_content_id')
      .references(() => places.id)
      .notNull(),
    direction: swipeDirectionEnum('direction').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_swipe_idx').on(table.userId, table.discoveryContentId)],
);
