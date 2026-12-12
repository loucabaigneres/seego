CREATE TABLE "city_profiles" (
	"city_id" integer PRIMARY KEY NOT NULL,
	"settings" text[] DEFAULT '{}'::text[] NOT NULL,
	"temp_high_c" smallint[] NOT NULL,
	"season_months" smallint[] NOT NULL,
	"daily_cost_eur" integer NOT NULL,
	"travel_hours" jsonb NOT NULL,
	"photo_url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "discovery_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"constraints" jsonb NOT NULL,
	"quiz" jsonb,
	"vetoed_city_ids" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"chosen_city_id" integer,
	"summaries" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"algo_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "discovery_swipes" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"place_id" uuid NOT NULL,
	"city_id" integer NOT NULL,
	"liked" boolean NOT NULL,
	"super_liked" boolean DEFAULT false NOT NULL,
	"view_duration_ms" integer,
	"detail_opened" boolean DEFAULT false NOT NULL,
	"reason" text,
	"position" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discovery_swipes_session_place" UNIQUE("session_id","place_id"),
	CONSTRAINT "discovery_swipes_session_position" UNIQUE("session_id","position"),
	CONSTRAINT "discovery_swipes_super_like_is_like" CHECK (NOT "discovery_swipes"."super_liked" OR "discovery_swipes"."liked")
);
--> statement-breakpoint
ALTER TABLE "city_profiles" ADD CONSTRAINT "city_profiles_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."cities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_sessions" ADD CONSTRAINT "discovery_sessions_trip_id_trip_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trip"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_sessions" ADD CONSTRAINT "discovery_sessions_chosen_city_id_cities_id_fk" FOREIGN KEY ("chosen_city_id") REFERENCES "public"."cities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_swipes" ADD CONSTRAINT "discovery_swipes_session_id_discovery_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."discovery_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_swipes" ADD CONSTRAINT "discovery_swipes_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_swipes" ADD CONSTRAINT "discovery_swipes_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."cities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "discovery_sessions_trip" ON "discovery_sessions" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "discovery_sessions_user" ON "discovery_sessions" USING btree ("user_id");--> statement-breakpoint
-- Écrit à la main (drizzle-kit ne génère ni données ni vue), ajouté à la migration générée :
-- 1. Profils des villes existantes, produits depuis CITY_PROFILES (src/catalogue/cityProfiles.ts),
--    que le seed écrit aussi pour une installation neuve. La jointure se fait sur le nom et le pays :
--    une ville absente ou nommée autrement n'a pas de profil, l'API la laisse alors hors du swipe et
--    le signale dans ses logs (« cities without a profile »).
INSERT INTO "city_profiles" ("city_id", "settings", "temp_high_c", "season_months", "daily_cost_eur", "travel_hours", "photo_url")
SELECT c."id", v.settings, v.temp_high_c, v.season_months, v.daily_cost_eur, v.travel_hours, v.photo_url
FROM (VALUES
  ('Ajaccio', 'France', ARRAY['coast', 'nature']::text[], ARRAY[13, 14, 16, 18, 22, 26, 29, 29, 26, 22, 18, 15]::smallint[], ARRAY[4, 5, 6, 7, 8, 9, 10]::smallint[], 140, '{"paris":3.5,"lyon":3,"marseille":3,"toulouse":3.5,"bordeaux":3.5,"lille":4,"nantes":4,"nice":3,"strasbourg":3.5,"rennes":4}'::jsonb, 'https://images.unsplash.com/photo-1590222808034-39725859323c'),
  ('Annecy', 'France', ARRAY['nature']::text[], ARRAY[5, 7, 12, 15, 20, 24, 27, 26, 21, 16, 9, 5]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 140, '{"paris":3,"lyon":1.5,"marseille":2,"toulouse":3,"bordeaux":3.5,"lille":3.5,"nantes":4,"nice":2,"strasbourg":2.5,"rennes":4}'::jsonb, 'https://images.unsplash.com/photo-1590274853934-90bff4d9ba9e'),
  ('Athènes', 'Grèce', ARRAY['city']::text[], ARRAY[13, 14, 17, 20, 25, 30, 33, 33, 29, 24, 19, 15]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 100, '{"paris":5.5,"lyon":5,"marseille":4.5,"toulouse":5,"bordeaux":5.5,"lille":6.5,"nantes":5.5,"nice":4.5,"strasbourg":6,"rennes":6.5}'::jsonb, 'https://images.unsplash.com/photo-1603565816030-6b389eeb23cb'),
  ('Barcelone', 'Espagne', ARRAY['city', 'coast']::text[], ARRAY[14, 15, 17, 19, 22, 26, 28, 29, 26, 22, 17, 14]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 140, '{"paris":3.5,"lyon":3,"marseille":3,"toulouse":3,"bordeaux":3,"lille":5,"nantes":3.5,"nice":3,"strasbourg":4.5,"rennes":4.5}'::jsonb, 'https://images.unsplash.com/photo-1583422409516-2895a77efded'),
  ('Bayonne', 'France', ARRAY['city', 'countryside']::text[], ARRAY[13, 14, 16, 17, 20, 23, 25, 26, 24, 21, 16, 13]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 115, '{"paris":4,"lyon":3.5,"marseille":3.5,"toulouse":2,"bordeaux":1.5,"lille":4.5,"nantes":3,"nice":4,"strasbourg":4.5,"rennes":3.5}'::jsonb, 'https://images.unsplash.com/photo-1663843194169-2104ab058b5b'),
  ('Berlin', 'Allemagne', ARRAY['city']::text[], ARRAY[3, 5, 9, 15, 19, 23, 25, 24, 20, 14, 8, 4]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 120, '{"paris":3.5,"lyon":4,"marseille":4,"toulouse":4.5,"bordeaux":4.5,"lille":4.5,"nantes":4,"nice":4,"strasbourg":4.5,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1599946347371-68eb71b16afc'),
  ('Biarritz', 'France', ARRAY['coast']::text[], ARRAY[13, 13, 15, 16, 19, 22, 24, 24, 23, 20, 16, 13]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 150, '{"paris":3.5,"lyon":3.5,"marseille":3,"toulouse":2,"bordeaux":1.5,"lille":3.5,"nantes":3,"nice":3.5,"strasbourg":3.5,"rennes":3}'::jsonb, 'https://images.unsplash.com/photo-1603061624410-810aa248dd19'),
  ('Bordeaux', 'France', ARRAY['city', 'countryside']::text[], ARRAY[10, 12, 15, 18, 21, 25, 27, 27, 24, 19, 14, 11]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 125, '{"paris":3,"lyon":3,"marseille":3,"toulouse":2,"bordeaux":0,"lille":3.5,"nantes":2,"nice":3.5,"strasbourg":3.5,"rennes":2.5}'::jsonb, 'https://images.unsplash.com/photo-1698608216843-67ae1151b2b8'),
  ('Dubrovnik', 'Croatie', ARRAY['coast', 'city']::text[], ARRAY[12, 13, 15, 18, 22, 26, 29, 29, 25, 21, 17, 13]::smallint[], ARRAY[4, 5, 6, 7, 8, 9, 10]::smallint[], 150, '{"paris":4.5,"lyon":4,"marseille":4,"toulouse":4.5,"bordeaux":4.5,"lille":5.5,"nantes":4.5,"nice":3.5,"strasbourg":5,"rennes":5.5}'::jsonb, 'https://images.unsplash.com/photo-1555990793-da11153b2473'),
  ('Florence', 'Italie', ARRAY['city', 'countryside']::text[], ARRAY[10, 12, 16, 19, 24, 29, 32, 32, 27, 21, 15, 11]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 140, '{"paris":3.5,"lyon":3,"marseille":3,"toulouse":3.5,"bordeaux":4,"lille":5,"nantes":4,"nice":3,"strasbourg":4.5,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1476362174823-3a23f4aa6d76'),
  ('Ibiza', 'Espagne', ARRAY['coast']::text[], ARRAY[15, 16, 17, 20, 23, 27, 30, 30, 28, 24, 19, 16]::smallint[], ARRAY[5, 6, 7, 8, 9, 10]::smallint[], 180, '{"paris":4,"lyon":3.5,"marseille":3.5,"toulouse":3,"bordeaux":3.5,"lille":5,"nantes":4,"nice":3.5,"strasbourg":5,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1631444195070-225ba8898160'),
  ('Lille', 'France', ARRAY['city']::text[], ARRAY[6, 7, 11, 14, 18, 21, 23, 23, 20, 15, 10, 7]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 105, '{"paris":2,"lyon":3,"marseille":3.5,"toulouse":3.5,"bordeaux":3.5,"lille":0,"nantes":3,"nice":3.5,"strasbourg":3,"rennes":3}'::jsonb, 'https://images.unsplash.com/photo-1709486815648-e34d369d7c6b'),
  ('Lisbonne', 'Portugal', ARRAY['city', 'coast']::text[], ARRAY[15, 16, 19, 20, 23, 26, 28, 29, 27, 23, 18, 15]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 110, '{"paris":4.5,"lyon":4.5,"marseille":4.5,"toulouse":4,"bordeaux":4,"lille":5.5,"nantes":4,"nice":4.5,"strasbourg":6,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1585208798174-6cedd86e019a'),
  ('Londres', 'Royaume-Uni', ARRAY['city']::text[], ARRAY[8, 9, 12, 15, 18, 22, 24, 23, 20, 16, 11, 8]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 190, '{"paris":2.5,"lyon":3.5,"marseille":4,"toulouse":3.5,"bordeaux":3.5,"lille":2,"nantes":3,"nice":4,"strasbourg":4.5,"rennes":4}'::jsonb, 'https://images.unsplash.com/photo-1533929736458-ca588d08c8be'),
  ('Lyon', 'France', ARRAY['city']::text[], ARRAY[7, 9, 14, 17, 21, 25, 28, 27, 23, 17, 11, 7]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 120, '{"paris":2.5,"lyon":0,"marseille":2,"toulouse":2.5,"bordeaux":3,"lille":3,"nantes":3,"nice":2,"strasbourg":2.5,"rennes":3}'::jsonb, 'https://images.unsplash.com/photo-1602087594298-706ccc894bfd'),
  ('Madrid', 'Espagne', ARRAY['city']::text[], ARRAY[10, 12, 16, 18, 22, 28, 32, 31, 26, 19, 13, 10]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 120, '{"paris":4,"lyon":3.5,"marseille":3.5,"toulouse":3,"bordeaux":3,"lille":5,"nantes":3.5,"nice":4,"strasbourg":5,"rennes":4.5}'::jsonb, 'https://images.unsplash.com/photo-1539037116277-4db20889f2d4'),
  ('Malaga', 'Espagne', ARRAY['city', 'coast']::text[], ARRAY[17, 18, 20, 22, 25, 28, 31, 31, 28, 24, 20, 18]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 105, '{"paris":4.5,"lyon":4,"marseille":4,"toulouse":3.5,"bordeaux":4,"lille":5.5,"nantes":4,"nice":4,"strasbourg":5.5,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1738680980399-9f369130b359'),
  ('Marbella', 'Espagne', ARRAY['coast']::text[], ARRAY[17, 17, 19, 21, 24, 27, 30, 30, 28, 24, 20, 17]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 150, '{"paris":4.5,"lyon":4,"marseille":4,"toulouse":4,"bordeaux":4,"lille":6,"nantes":4,"nice":4,"strasbourg":6,"rennes":5.5}'::jsonb, 'https://images.unsplash.com/photo-1589642073293-d0d511afb66e'),
  ('Marseille', 'France', ARRAY['city', 'coast']::text[], ARRAY[12, 13, 16, 19, 23, 27, 30, 30, 26, 21, 15, 12]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 115, '{"paris":3.5,"lyon":2,"marseille":0,"toulouse":2.5,"bordeaux":3,"lille":3.5,"nantes":3.5,"nice":1.5,"strasbourg":3.5,"rennes":3.5}'::jsonb, 'https://images.unsplash.com/photo-1566838217578-1903568a76d9'),
  ('Milan', 'Italie', ARRAY['city']::text[], ARRAY[6, 9, 14, 18, 23, 27, 30, 29, 24, 18, 11, 7]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 150, '{"paris":3.5,"lyon":3,"marseille":3,"toulouse":3.5,"bordeaux":3.5,"lille":4.5,"nantes":3.5,"nice":3,"strasbourg":4,"rennes":4.5}'::jsonb, 'https://images.unsplash.com/photo-1610016302534-6f67f1c968d8'),
  ('Munich', 'Allemagne', ARRAY['city', 'nature']::text[], ARRAY[3, 5, 10, 14, 19, 22, 24, 24, 20, 14, 8, 4]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 145, '{"paris":3.5,"lyon":3.5,"marseille":3.5,"toulouse":3.5,"bordeaux":4,"lille":4.5,"nantes":4,"nice":3.5,"strasbourg":4,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1595867818082-083862f3d630'),
  ('Mykonos', 'Grèce', ARRAY['coast']::text[], ARRAY[14, 14, 16, 19, 22, 26, 27, 27, 25, 22, 19, 16]::smallint[], ARRAY[5, 6, 7, 8, 9, 10]::smallint[], 210, '{"paris":5.5,"lyon":5,"marseille":5,"toulouse":5.5,"bordeaux":5.5,"lille":6.5,"nantes":6,"nice":4.5,"strasbourg":6,"rennes":7}'::jsonb, 'https://images.unsplash.com/photo-1601581875309-fafbf2d3ed3a'),
  ('Naples', 'Italie', ARRAY['city', 'coast']::text[], ARRAY[13, 14, 16, 19, 23, 27, 30, 30, 27, 23, 18, 14]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 100, '{"paris":4,"lyon":3.5,"marseille":3.5,"toulouse":4,"bordeaux":4,"lille":5.5,"nantes":4.5,"nice":3.5,"strasbourg":5,"rennes":5.5}'::jsonb, 'https://images.unsplash.com/photo-1768322264436-9b766658d037'),
  ('Nice', 'France', ARRAY['city', 'coast']::text[], ARRAY[13, 14, 16, 18, 22, 25, 28, 28, 25, 21, 17, 14]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 145, '{"paris":3.5,"lyon":2,"marseille":1.5,"toulouse":3,"bordeaux":3.5,"lille":3.5,"nantes":3.5,"nice":0,"strasbourg":3,"rennes":3.5}'::jsonb, 'https://images.unsplash.com/photo-1643914729809-4aa59fdc4c17'),
  ('Palerme', 'Italie', ARRAY['city', 'coast']::text[], ARRAY[16, 16, 17, 20, 23, 27, 30, 30, 28, 25, 21, 17]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 95, '{"paris":4.5,"lyon":4,"marseille":3.5,"toulouse":4,"bordeaux":4.5,"lille":5.5,"nantes":4.5,"nice":3.5,"strasbourg":5,"rennes":5.5}'::jsonb, 'https://images.unsplash.com/photo-1728822953022-cb255a2d7c79'),
  ('Palma', 'Espagne', ARRAY['coast', 'nature']::text[], ARRAY[15, 15, 17, 20, 23, 28, 31, 31, 28, 24, 19, 16]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 135, '{"paris":4,"lyon":3.5,"marseille":3,"toulouse":3,"bordeaux":3.5,"lille":5,"nantes":3.5,"nice":3.5,"strasbourg":5,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1791539251171-04c27686df9e'),
  ('Paris', 'France', ARRAY['city']::text[], ARRAY[7, 9, 13, 16, 20, 23, 25, 25, 21, 16, 11, 8]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 170, '{"paris":0,"lyon":2.5,"marseille":3.5,"toulouse":3.5,"bordeaux":3,"lille":2,"nantes":2.5,"nice":3.5,"strasbourg":2.5,"rennes":2.5}'::jsonb, 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34'),
  ('Porto', 'Portugal', ARRAY['city', 'coast']::text[], ARRAY[14, 15, 17, 18, 20, 23, 25, 25, 24, 21, 17, 15]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 100, '{"paris":4,"lyon":4,"marseille":4,"toulouse":3.5,"bordeaux":3.5,"lille":5.5,"nantes":3.5,"nice":4.5,"strasbourg":5.5,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1555881400-74d7acaacd8b'),
  ('Rome', 'Italie', ARRAY['city']::text[], ARRAY[12, 13, 16, 19, 24, 28, 31, 31, 27, 22, 16, 13]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 140, '{"paris":4,"lyon":3.5,"marseille":3.5,"toulouse":3.5,"bordeaux":4,"lille":5,"nantes":4,"nice":3,"strasbourg":4.5,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1552832230-c0197dd311b5'),
  ('Santorin', 'Grèce', ARRAY['coast']::text[], ARRAY[14, 14, 16, 19, 23, 27, 28, 28, 26, 23, 19, 16]::smallint[], ARRAY[4, 5, 6, 7, 8, 9, 10]::smallint[], 190, '{"paris":5.5,"lyon":5,"marseille":5,"toulouse":5.5,"bordeaux":5.5,"lille":6.5,"nantes":6,"nice":5,"strasbourg":6,"rennes":7}'::jsonb, 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff'),
  ('Split', 'Croatie', ARRAY['coast', 'city']::text[], ARRAY[11, 12, 15, 18, 23, 27, 30, 30, 26, 21, 16, 12]::smallint[], ARRAY[4, 5, 6, 7, 8, 9, 10]::smallint[], 120, '{"paris":4,"lyon":4,"marseille":3.5,"toulouse":4,"bordeaux":4.5,"lille":5,"nantes":4.5,"nice":3.5,"strasbourg":4.5,"rennes":5.5}'::jsonb, 'https://images.unsplash.com/photo-1575540291670-8d3b26f7d327'),
  ('Séville', 'Espagne', ARRAY['city']::text[], ARRAY[16, 18, 22, 24, 28, 33, 36, 36, 32, 26, 20, 16]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 105, '{"paris":4.5,"lyon":4,"marseille":4,"toulouse":3.5,"bordeaux":4,"lille":5.5,"nantes":4,"nice":4.5,"strasbourg":5.5,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1688404808661-92f72f2ea258'),
  ('Valence', 'Espagne', ARRAY['city', 'coast']::text[], ARRAY[16, 17, 19, 21, 24, 28, 30, 31, 28, 24, 19, 16]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 100, '{"paris":4,"lyon":3.5,"marseille":3.5,"toulouse":3,"bordeaux":3.5,"lille":5,"nantes":3.5,"nice":3.5,"strasbourg":5,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1761145190274-4558a9a2f74e'),
  ('Valence', 'France', ARRAY['countryside']::text[], ARRAY[8, 10, 15, 18, 22, 26, 29, 29, 24, 18, 12, 8]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 90, '{"paris":3,"lyon":1,"marseille":1.5,"toulouse":2.5,"bordeaux":3,"lille":4,"nantes":3.5,"nice":2,"strasbourg":3,"rennes":4}'::jsonb, NULL),
  ('Venise', 'Italie', ARRAY['city']::text[], ARRAY[7, 9, 13, 17, 22, 26, 29, 28, 24, 18, 12, 8]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 170, '{"paris":3.5,"lyon":3.5,"marseille":3.5,"toulouse":3.5,"bordeaux":4,"lille":4.5,"nantes":4,"nice":3,"strasbourg":4,"rennes":5}'::jsonb, 'https://images.unsplash.com/photo-1514890547357-a9ee288728e0')
) AS v(name, country, settings, temp_high_c, season_months, daily_cost_eur, travel_hours, photo_url)
JOIN "cities" c ON c."name" = v.name AND c."country" = v.country
ON CONFLICT ("city_id") DO NOTHING;--> statement-breakpoint
-- 2. Le niveau de prix des lieux s'affiche en euros (« €€ ») et plus en dollars (« $$ »).
--    Même vue que la migration 0008, à ce seul caractère près. Les lectures qui comptent les
--    symboles (rang de prix de l'itinéraire) ne changent pas : un « € » compte pour un.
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
