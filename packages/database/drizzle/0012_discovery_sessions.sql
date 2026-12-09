CREATE TABLE "city_profiles" (
	"city_id" integer PRIMARY KEY NOT NULL,
	"settings" text[] DEFAULT '{}'::text[] NOT NULL,
	"temp_high_c" smallint[] NOT NULL,
	"season_months" smallint[] NOT NULL,
	"daily_cost_eur" integer NOT NULL,
	"travel_hours" jsonb NOT NULL,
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
	"view_duration_ms" integer,
	"detail_opened" boolean DEFAULT false NOT NULL,
	"reason" text,
	"position" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discovery_swipes_session_place" UNIQUE("session_id","place_id")
);
--> statement-breakpoint
ALTER TABLE "city_profiles" ADD CONSTRAINT "city_profiles_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."cities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_sessions" ADD CONSTRAINT "discovery_sessions_trip_id_trip_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trip"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_sessions" ADD CONSTRAINT "discovery_sessions_chosen_city_id_cities_id_fk" FOREIGN KEY ("chosen_city_id") REFERENCES "public"."cities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_swipes" ADD CONSTRAINT "discovery_swipes_session_id_discovery_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."discovery_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_swipes" ADD CONSTRAINT "discovery_swipes_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_swipes" ADD CONSTRAINT "discovery_swipes_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."cities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "discovery_sessions_trip" ON "discovery_sessions" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "discovery_sessions_user" ON "discovery_sessions" USING btree ("user_id");--> statement-breakpoint
-- Profils des villes existantes, recopiés de packages/database/src/catalogue/cityProfiles.ts
-- (le seed les écrit aussi pour une installation neuve). Une ville absente est ignorée.
INSERT INTO "city_profiles" ("city_id", "settings", "temp_high_c", "season_months", "daily_cost_eur", "travel_hours")
SELECT c."id", v.settings, v.temp_high_c, v.season_months, v.daily_cost_eur, v.travel_hours
FROM (VALUES
  ('Ajaccio', 'France', ARRAY['coast', 'nature']::text[], ARRAY[13, 14, 16, 18, 22, 26, 29, 29, 26, 22, 18, 15]::smallint[], ARRAY[4, 5, 6, 7, 8, 9, 10]::smallint[], 140, '{"paris": 3.5, "lyon": 3, "marseille": 3, "toulouse": 3.5, "bordeaux": 3.5, "lille": 4, "nantes": 4, "nice": 3, "strasbourg": 3.5, "rennes": 4}'::jsonb),
  ('Annecy', 'France', ARRAY['nature']::text[], ARRAY[5, 7, 12, 15, 20, 24, 27, 26, 21, 16, 9, 5]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 140, '{"paris": 3, "lyon": 1.5, "marseille": 2, "toulouse": 3, "bordeaux": 3.5, "lille": 3.5, "nantes": 4, "nice": 2, "strasbourg": 2.5, "rennes": 4}'::jsonb),
  ('Athènes', 'Grèce', ARRAY['city']::text[], ARRAY[13, 14, 17, 20, 25, 30, 33, 33, 29, 24, 19, 15]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 100, '{"paris": 5.5, "lyon": 5, "marseille": 4.5, "toulouse": 5, "bordeaux": 5.5, "lille": 6.5, "nantes": 5.5, "nice": 4.5, "strasbourg": 6, "rennes": 6.5}'::jsonb),
  ('Barcelone', 'Espagne', ARRAY['city', 'coast']::text[], ARRAY[14, 15, 17, 19, 22, 26, 28, 29, 26, 22, 17, 14]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 140, '{"paris": 3.5, "lyon": 3, "marseille": 3, "toulouse": 3, "bordeaux": 3, "lille": 5, "nantes": 3.5, "nice": 3, "strasbourg": 4.5, "rennes": 4.5}'::jsonb),
  ('Bayonne', 'France', ARRAY['city', 'countryside']::text[], ARRAY[13, 14, 16, 17, 20, 23, 25, 26, 24, 21, 16, 13]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 115, '{"paris": 4, "lyon": 3.5, "marseille": 3.5, "toulouse": 2, "bordeaux": 1.5, "lille": 4.5, "nantes": 3, "nice": 4, "strasbourg": 4.5, "rennes": 3.5}'::jsonb),
  ('Berlin', 'Allemagne', ARRAY['city']::text[], ARRAY[3, 5, 9, 15, 19, 23, 25, 24, 20, 14, 8, 4]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 120, '{"paris": 3.5, "lyon": 4, "marseille": 4, "toulouse": 4.5, "bordeaux": 4.5, "lille": 4.5, "nantes": 4, "nice": 4, "strasbourg": 4.5, "rennes": 5}'::jsonb),
  ('Biarritz', 'France', ARRAY['coast']::text[], ARRAY[13, 13, 15, 16, 19, 22, 24, 24, 23, 20, 16, 13]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 150, '{"paris": 3.5, "lyon": 3.5, "marseille": 3, "toulouse": 2, "bordeaux": 1.5, "lille": 3.5, "nantes": 3, "nice": 3.5, "strasbourg": 3.5, "rennes": 3}'::jsonb),
  ('Bordeaux', 'France', ARRAY['city', 'countryside']::text[], ARRAY[10, 12, 15, 18, 21, 25, 27, 27, 24, 19, 14, 11]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 125, '{"paris": 3, "lyon": 3, "marseille": 3, "toulouse": 2, "bordeaux": 0, "lille": 3.5, "nantes": 2, "nice": 3.5, "strasbourg": 3.5, "rennes": 2.5}'::jsonb),
  ('Dubrovnik', 'Croatie', ARRAY['coast', 'city']::text[], ARRAY[12, 13, 15, 18, 22, 26, 29, 29, 25, 21, 17, 13]::smallint[], ARRAY[4, 5, 6, 7, 8, 9, 10]::smallint[], 150, '{"paris": 4.5, "lyon": 4, "marseille": 4, "toulouse": 4.5, "bordeaux": 4.5, "lille": 5.5, "nantes": 4.5, "nice": 3.5, "strasbourg": 5, "rennes": 5.5}'::jsonb),
  ('Florence', 'Italie', ARRAY['city', 'countryside']::text[], ARRAY[10, 12, 16, 19, 24, 29, 32, 32, 27, 21, 15, 11]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 140, '{"paris": 3.5, "lyon": 3, "marseille": 3, "toulouse": 3.5, "bordeaux": 4, "lille": 5, "nantes": 4, "nice": 3, "strasbourg": 4.5, "rennes": 5}'::jsonb),
  ('Ibiza', 'Espagne', ARRAY['coast']::text[], ARRAY[15, 16, 17, 20, 23, 27, 30, 30, 28, 24, 19, 16]::smallint[], ARRAY[5, 6, 7, 8, 9, 10]::smallint[], 180, '{"paris": 4, "lyon": 3.5, "marseille": 3.5, "toulouse": 3, "bordeaux": 3.5, "lille": 5, "nantes": 4, "nice": 3.5, "strasbourg": 5, "rennes": 5}'::jsonb),
  ('Lille', 'France', ARRAY['city']::text[], ARRAY[6, 7, 11, 14, 18, 21, 23, 23, 20, 15, 10, 7]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 105, '{"paris": 2, "lyon": 3, "marseille": 3.5, "toulouse": 3.5, "bordeaux": 3.5, "lille": 0, "nantes": 3, "nice": 3.5, "strasbourg": 3, "rennes": 3}'::jsonb),
  ('Lisbonne', 'Portugal', ARRAY['city', 'coast']::text[], ARRAY[15, 16, 19, 20, 23, 26, 28, 29, 27, 23, 18, 15]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 110, '{"paris": 4.5, "lyon": 4.5, "marseille": 4.5, "toulouse": 4, "bordeaux": 4, "lille": 5.5, "nantes": 4, "nice": 4.5, "strasbourg": 6, "rennes": 5}'::jsonb),
  ('Londres', 'Royaume-Uni', ARRAY['city']::text[], ARRAY[8, 9, 12, 15, 18, 22, 24, 23, 20, 16, 11, 8]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 190, '{"paris": 2.5, "lyon": 3.5, "marseille": 4, "toulouse": 3.5, "bordeaux": 3.5, "lille": 2, "nantes": 3, "nice": 4, "strasbourg": 4.5, "rennes": 4}'::jsonb),
  ('Lyon', 'France', ARRAY['city']::text[], ARRAY[7, 9, 14, 17, 21, 25, 28, 27, 23, 17, 11, 7]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 120, '{"paris": 2.5, "lyon": 0, "marseille": 2, "toulouse": 2.5, "bordeaux": 3, "lille": 3, "nantes": 3, "nice": 2, "strasbourg": 2.5, "rennes": 3}'::jsonb),
  ('Madrid', 'Espagne', ARRAY['city']::text[], ARRAY[10, 12, 16, 18, 22, 28, 32, 31, 26, 19, 13, 10]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 120, '{"paris": 4, "lyon": 3.5, "marseille": 3.5, "toulouse": 3, "bordeaux": 3, "lille": 5, "nantes": 3.5, "nice": 4, "strasbourg": 5, "rennes": 4.5}'::jsonb),
  ('Malaga', 'Espagne', ARRAY['city', 'coast']::text[], ARRAY[17, 18, 20, 22, 25, 28, 31, 31, 28, 24, 20, 18]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 105, '{"paris": 4.5, "lyon": 4, "marseille": 4, "toulouse": 3.5, "bordeaux": 4, "lille": 5.5, "nantes": 4, "nice": 4, "strasbourg": 5.5, "rennes": 5}'::jsonb),
  ('Marbella', 'Espagne', ARRAY['coast']::text[], ARRAY[17, 17, 19, 21, 24, 27, 30, 30, 28, 24, 20, 17]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 150, '{"paris": 4.5, "lyon": 4, "marseille": 4, "toulouse": 4, "bordeaux": 4, "lille": 6, "nantes": 4, "nice": 4, "strasbourg": 6, "rennes": 5.5}'::jsonb),
  ('Marseille', 'France', ARRAY['city', 'coast']::text[], ARRAY[12, 13, 16, 19, 23, 27, 30, 30, 26, 21, 15, 12]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 115, '{"paris": 3.5, "lyon": 2, "marseille": 0, "toulouse": 2.5, "bordeaux": 3, "lille": 3.5, "nantes": 3.5, "nice": 1.5, "strasbourg": 3.5, "rennes": 3.5}'::jsonb),
  ('Milan', 'Italie', ARRAY['city']::text[], ARRAY[6, 9, 14, 18, 23, 27, 30, 29, 24, 18, 11, 7]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 150, '{"paris": 3.5, "lyon": 3, "marseille": 3, "toulouse": 3.5, "bordeaux": 3.5, "lille": 4.5, "nantes": 3.5, "nice": 3, "strasbourg": 4, "rennes": 4.5}'::jsonb),
  ('Munich', 'Allemagne', ARRAY['city', 'nature']::text[], ARRAY[3, 5, 10, 14, 19, 22, 24, 24, 20, 14, 8, 4]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 145, '{"paris": 3.5, "lyon": 3.5, "marseille": 3.5, "toulouse": 3.5, "bordeaux": 4, "lille": 4.5, "nantes": 4, "nice": 3.5, "strasbourg": 4, "rennes": 5}'::jsonb),
  ('Mykonos', 'Grèce', ARRAY['coast']::text[], ARRAY[14, 14, 16, 19, 22, 26, 27, 27, 25, 22, 19, 16]::smallint[], ARRAY[5, 6, 7, 8, 9, 10]::smallint[], 210, '{"paris": 5.5, "lyon": 5, "marseille": 5, "toulouse": 5.5, "bordeaux": 5.5, "lille": 6.5, "nantes": 6, "nice": 4.5, "strasbourg": 6, "rennes": 7}'::jsonb),
  ('Naples', 'Italie', ARRAY['city', 'coast']::text[], ARRAY[13, 14, 16, 19, 23, 27, 30, 30, 27, 23, 18, 14]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 100, '{"paris": 4, "lyon": 3.5, "marseille": 3.5, "toulouse": 4, "bordeaux": 4, "lille": 5.5, "nantes": 4.5, "nice": 3.5, "strasbourg": 5, "rennes": 5.5}'::jsonb),
  ('Nice', 'France', ARRAY['city', 'coast']::text[], ARRAY[13, 14, 16, 18, 22, 25, 28, 28, 25, 21, 17, 14]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 145, '{"paris": 3.5, "lyon": 2, "marseille": 1.5, "toulouse": 3, "bordeaux": 3.5, "lille": 3.5, "nantes": 3.5, "nice": 0, "strasbourg": 3, "rennes": 3.5}'::jsonb),
  ('Palerme', 'Italie', ARRAY['city', 'coast']::text[], ARRAY[16, 16, 17, 20, 23, 27, 30, 30, 28, 25, 21, 17]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 95, '{"paris": 4.5, "lyon": 4, "marseille": 3.5, "toulouse": 4, "bordeaux": 4.5, "lille": 5.5, "nantes": 4.5, "nice": 3.5, "strasbourg": 5, "rennes": 5.5}'::jsonb),
  ('Palma', 'Espagne', ARRAY['coast', 'nature']::text[], ARRAY[15, 15, 17, 20, 23, 28, 31, 31, 28, 24, 19, 16]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 135, '{"paris": 4, "lyon": 3.5, "marseille": 3, "toulouse": 3, "bordeaux": 3.5, "lille": 5, "nantes": 3.5, "nice": 3.5, "strasbourg": 5, "rennes": 5}'::jsonb),
  ('Paris', 'France', ARRAY['city']::text[], ARRAY[7, 9, 13, 16, 20, 23, 25, 25, 21, 16, 11, 8]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 170, '{"paris": 0, "lyon": 2.5, "marseille": 3.5, "toulouse": 3.5, "bordeaux": 3, "lille": 2, "nantes": 2.5, "nice": 3.5, "strasbourg": 2.5, "rennes": 2.5}'::jsonb),
  ('Porto', 'Portugal', ARRAY['city', 'coast']::text[], ARRAY[14, 15, 17, 18, 20, 23, 25, 25, 24, 21, 17, 15]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 100, '{"paris": 4, "lyon": 4, "marseille": 4, "toulouse": 3.5, "bordeaux": 3.5, "lille": 5.5, "nantes": 3.5, "nice": 4.5, "strasbourg": 5.5, "rennes": 5}'::jsonb),
  ('Rome', 'Italie', ARRAY['city']::text[], ARRAY[12, 13, 16, 19, 24, 28, 31, 31, 27, 22, 16, 13]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 140, '{"paris": 4, "lyon": 3.5, "marseille": 3.5, "toulouse": 3.5, "bordeaux": 4, "lille": 5, "nantes": 4, "nice": 3, "strasbourg": 4.5, "rennes": 5}'::jsonb),
  ('Santorin', 'Grèce', ARRAY['coast']::text[], ARRAY[14, 14, 16, 19, 23, 27, 28, 28, 26, 23, 19, 16]::smallint[], ARRAY[4, 5, 6, 7, 8, 9, 10]::smallint[], 190, '{"paris": 5.5, "lyon": 5, "marseille": 5, "toulouse": 5.5, "bordeaux": 5.5, "lille": 6.5, "nantes": 6, "nice": 5, "strasbourg": 6, "rennes": 7}'::jsonb),
  ('Split', 'Croatie', ARRAY['coast', 'city']::text[], ARRAY[11, 12, 15, 18, 23, 27, 30, 30, 26, 21, 16, 12]::smallint[], ARRAY[4, 5, 6, 7, 8, 9, 10]::smallint[], 120, '{"paris": 4, "lyon": 4, "marseille": 3.5, "toulouse": 4, "bordeaux": 4.5, "lille": 5, "nantes": 4.5, "nice": 3.5, "strasbourg": 4.5, "rennes": 5.5}'::jsonb),
  ('Séville', 'Espagne', ARRAY['city']::text[], ARRAY[16, 18, 22, 24, 28, 33, 36, 36, 32, 26, 20, 16]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 105, '{"paris": 4.5, "lyon": 4, "marseille": 4, "toulouse": 3.5, "bordeaux": 4, "lille": 5.5, "nantes": 4, "nice": 4.5, "strasbourg": 5.5, "rennes": 5}'::jsonb),
  ('Valence', 'Espagne', ARRAY['city', 'coast']::text[], ARRAY[16, 17, 19, 21, 24, 28, 30, 31, 28, 24, 19, 16]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 100, '{"paris": 4, "lyon": 3.5, "marseille": 3.5, "toulouse": 3, "bordeaux": 3.5, "lille": 5, "nantes": 3.5, "nice": 3.5, "strasbourg": 5, "rennes": 5}'::jsonb),
  ('Valence', 'France', ARRAY['countryside']::text[], ARRAY[8, 10, 15, 18, 22, 26, 29, 29, 24, 18, 12, 8]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 90, '{"paris": 3, "lyon": 1, "marseille": 1.5, "toulouse": 2.5, "bordeaux": 3, "lille": 4, "nantes": 3.5, "nice": 2, "strasbourg": 3, "rennes": 4}'::jsonb),
  ('Venise', 'Italie', ARRAY['city']::text[], ARRAY[7, 9, 13, 17, 22, 26, 29, 28, 24, 18, 12, 8]::smallint[], ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[], 170, '{"paris": 3.5, "lyon": 3.5, "marseille": 3.5, "toulouse": 3.5, "bordeaux": 4, "lille": 4.5, "nantes": 4, "nice": 3, "strasbourg": 4, "rennes": 5}'::jsonb)
) AS v(name, country, settings, temp_high_c, season_months, daily_cost_eur, travel_hours)
JOIN "cities" c ON c."name" = v.name AND c."country" = v.country
ON CONFLICT ("city_id") DO NOTHING;
