import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { cities, places } from './catalogue.js';
import { trip } from './trip.js';

/**
 * Recommandation de destination à partir des swipes (refonte « LA destination »).
 *
 * `city_profiles` décrit chaque ville par des critères stables (décor, climat, prix, saison,
 * trajet) : ce sont les filtres et le point de départ du modèle. Les goûts de la ville sont
 * calculés à partir de ses lieux, ils ne sont pas stockés.
 *
 * `discovery_sessions` / `discovery_swipes` gardent chaque session de swipe au fil de l'eau :
 * le modèle les relit à chaque carte, et elles permettent de rejouer et de régler l'algorithme.
 */

/** Décors du questionnaire (`landscapes`). */
export const citySettings = ['city', 'coast', 'nature', 'countryside'] as const;
export type CitySetting = (typeof citySettings)[number];

/** Villes de départ proposées avant le swipe. */
export const departureCities = [
  'paris',
  'lyon',
  'marseille',
  'toulouse',
  'bordeaux',
  'lille',
  'nantes',
  'nice',
  'strasbourg',
  'rennes',
] as const;
export type DepartureCity = (typeof departureCities)[number];

export const cityProfiles = pgTable('city_profiles', {
  cityId: integer('city_id')
    .primaryKey()
    .references(() => cities.id, { onDelete: 'cascade' }),
  settings: text('settings')
    .array()
    .$type<CitySetting[]>()
    .notNull()
    .default(sql`'{}'::text[]`),
  // Température maximale moyenne (°C), de janvier à décembre
  tempHighC: smallint('temp_high_c').array().notNull(),
  // Mois (1 à 12) où la destination vaut le voyage : hors de ces mois, elle est écartée
  seasonMonths: smallint('season_months').array().notNull(),
  // Coût moyen par personne et par jour, hors transport (hébergement partagé, repas, une visite)
  dailyCostEur: integer('daily_cost_eur').notNull(),
  // Trajet aller porte à porte estimé, en heures, depuis chaque ville de départ
  travelHours: jsonb('travel_hours').$type<Record<DepartureCity, number>>().notNull(),
  // Photo de la ville (Unsplash, licence libre) ; à défaut, celle de son activité la plus connue
  photoUrl: text('photo_url'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Contraintes posées avant le swipe. Toutes facultatives. */
export type DiscoveryConstraints = {
  // Dates saisies (AAAA-MM-JJ) ; absentes des sessions créées avant leur ajout
  startDate?: string | null;
  endDate?: string | null;
  month: number | null; // 1 à 12, mois de départ
  durationDays: number | null; // en jours, déduite des dates quand les deux sont connues
  budgetEur: number | null; // par personne pour le séjour, hors transport
  departure: DepartureCity | null;
  // Destination choisie sur l'accueil : le swipe se limite à ce pays, ou à cette ville
  country?: string | null;
  cityId?: number | null;
};

/** Réponses du questionnaire « Guide-moi » au début de la session (copie, pour le rejeu). */
export type DiscoveryQuiz = {
  landscapes: string[];
  vibes: string[];
  travelWith: string[];
  climates: string[];
};

/** `facts` : empreinte des éléments donnés au modèle d'IA (goûts, lieux aimés, météo). */
export type DestinationSummary = { facts: string; text: string };

export const discoverySessions = pgTable(
  'discovery_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trip.id, { onDelete: 'cascade' }),
    // Compte ou identifiant invité (`guest_<uuid>`), comme `trip.user_id`
    userId: text('user_id').notNull(),
    constraints: jsonb('constraints').$type<DiscoveryConstraints>().notNull(),
    quiz: jsonb('quiz').$type<DiscoveryQuiz>(),
    // Villes écartées par « Pas cette ville »
    vetoedCityIds: integer('vetoed_city_ids')
      .array()
      .notNull()
      .default(sql`'{}'::integer[]`),
    // Une ville supprimée du catalogue laisse la session, sans ville choisie
    chosenCityId: integer('chosen_city_id').references(() => cities.id, { onDelete: 'set null' }),
    // Descriptions « Pourquoi {ville} » déjà rédigées, par ville, avec l'empreinte de ce qui a servi
    // à les écrire : elles ne sont réécrites que si ces éléments changent
    summaries: jsonb('summaries')
      .$type<Record<string, DestinationSummary>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    algoVersion: text('algo_version').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
  },
  (t) => [
    index('discovery_sessions_trip').on(t.tripId),
    index('discovery_sessions_user').on(t.userId),
  ],
);

/** Pourquoi une carte a été montrée : meilleure ville, sa rivale, ou exploration. */
export const swipeReasons = ['best', 'rival', 'explore'] as const;
export type SwipeReason = (typeof swipeReasons)[number];

export const discoverySwipes = pgTable(
  'discovery_swipes',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => discoverySessions.id, { onDelete: 'cascade' }),
    // Un lieu ou une ville supprimés du catalogue emportent leurs swipes : le modèle ne lit que
    // les lieux du catalogue (une simple désactivation, `is_active`, les garde)
    placeId: uuid('place_id')
      .notNull()
      .references(() => places.id, { onDelete: 'cascade' }),
    cityId: integer('city_id')
      .notNull()
      .references(() => cities.id, { onDelete: 'cascade' }),
    liked: boolean('liked').notNull(),
    // Super like : un like appuyé, qui pèse plus dans le modèle (toujours un like)
    superLiked: boolean('super_liked').notNull().default(false),
    viewDurationMs: integer('view_duration_ms'),
    // Fiche ouverte ou photos parcourues : un signe d'intérêt
    detailOpened: boolean('detail_opened').notNull().default(false),
    reason: text('reason').$type<SwipeReason>(),
    position: smallint('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('discovery_swipes_session_place').on(t.sessionId, t.placeId),
    // L'ordre des swipes : la session est verrouillée pendant l'écriture (`recordSwipe`)
    unique('discovery_swipes_session_position').on(t.sessionId, t.position),
    check('discovery_swipes_super_like_is_like', sql`NOT ${t.superLiked} OR ${t.liked}`),
  ],
);
