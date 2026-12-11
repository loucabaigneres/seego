-- Le niveau de prix des lieux s'affiche en euros (« €€ ») et plus en dollars (« $$ »).
-- Même vue que la migration 0008, à ce seul caractère près. Les lectures qui comptent les
-- symboles (rang de prix de l'itinéraire) ne changent pas : un « € » compte pour un.
CREATE OR REPLACE VIEW "discovery_content" AS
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
  p."is_active"
FROM "places" p
LEFT JOIN "cities" c ON c."id" = p."city_id"
LEFT JOIN "place_details" pd ON pd."place_id" = p."id"
CROSS JOIN LATERAL (
  SELECT
    pd."details"->'legacy' AS legacy,
    regexp_match(
      pd."details"->'legacy'->>'coordinates',
      '^\s*POINT\s*\(\s*(-?[0-9]+(?:\.[0-9]+)?(?:[eE][-+]?[0-9]+)?)\s+(-?[0-9]+(?:\.[0-9]+)?(?:[eE][-+]?[0-9]+)?)\s*\)\s*$',
      'i'
    ) AS point,
    (cardinality(p."themes") + cardinality(p."cuisines") + cardinality(p."ambiance")
      + cardinality(p."amenities") > 0 OR p."hotel_style" IS NOT NULL) AS labelled
) x;
