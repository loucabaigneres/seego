import {
  type DiscoveryConstraints,
  type DiscoveryQuiz,
  schema,
  type SwipeReason,
} from '@seego/database';
import { TRPCError } from '@trpc/server';
import { createHash } from 'node:crypto';
import { and, arrayOverlaps, asc, eq, gt, isNull, or, type SQL } from 'drizzle-orm';
import type { Context } from '../../trpc/context.js';
import { callerIdentities } from '../tripAccess.js';
import { loadCatalog } from '../catalog.js';
import type { ModelCatalogue } from './catalogue.js';
import {
  type Catalogue,
  computeState,
  type Exclusions,
  featureShare,
  type ModelState,
  nextCards,
  type NextCard,
  type Proposal,
  proposals,
  type SessionInput,
  topTastes,
  WHEELCHAIR,
} from './model.js';
import type { PlaceKind, SummaryInput } from './summary.js';

const { discoverySessions, discoverySwipes, places, trip } = schema;

type SessionContext = Pick<Context, 'db' | 'user' | 'guestId'>;

export type SessionRow = typeof discoverySessions.$inferSelect;

const SESSION_NOT_FOUND = "Cette session de swipe n'existe pas ou n'est plus la tienne.";

/** The caller's session and its swipes in order, or NOT_FOUND. */
export async function loadSession(
  ctx: SessionContext,
  sessionId: string,
): Promise<{ row: SessionRow; input: SessionInput; catalogue: ModelCatalogue }> {
  const [row] = await ctx.db
    .select()
    .from(discoverySessions)
    .where(eq(discoverySessions.id, sessionId));
  if (!row || !callerIdentities(ctx).includes(row.userId)) {
    throw new TRPCError({ code: 'NOT_FOUND', message: SESSION_NOT_FOUND });
  }
  const [swipes, catalogue, [travelers]] = await Promise.all([
    ctx.db
      .select({
        placeId: discoverySwipes.placeId,
        liked: discoverySwipes.liked,
        detailOpened: discoverySwipes.detailOpened,
        superLiked: discoverySwipes.superLiked,
      })
      .from(discoverySwipes)
      .where(eq(discoverySwipes.sessionId, row.id))
      .orderBy(asc(discoverySwipes.position)),
    loadCatalog(ctx.db),
    // Read from the trip, not copied into the session: an answer changed later applies too.
    ctx.db
      .select({ medicalConditions: trip.medicalConditions, ages: trip.ages })
      .from(trip)
      .where(eq(trip.id, row.tripId)),
  ]);
  return { row, input: toSessionInput(row, swipes, exclusionsOf(travelers)), catalogue };
}

export function toSessionInput(
  row: Pick<SessionRow, 'id' | 'constraints' | 'quiz' | 'vetoedCityIds'>,
  swipes: SessionInput['swipes'],
  exclusions?: Exclusions,
): SessionInput {
  return {
    swipes,
    constraints: row.constraints,
    quiz: row.quiz,
    vetoedCityIds: row.vetoedCityIds,
    seed: row.id,
    exclusions,
  };
}

type Swipe = SessionInput['swipes'][number];

/**
 * Records a swipe once, after the session's last one, and returns all its swipes in order. The
 * session row stays locked while it is read and written: the web sends a swipe without waiting
 * for the previous answer, and two close requests must neither share a position nor miss each
 * other's swipe (the card just swiped would come back in the deck).
 */
export async function recordSwipe(
  db: SessionContext['db'],
  row: Pick<SessionRow, 'id'>,
  swipe: Swipe & Pick<typeof discoverySwipes.$inferInsert, 'cityId' | 'viewDurationMs' | 'reason'>,
): Promise<Swipe[]> {
  return db.transaction(async (tx) => {
    await tx
      .select({ id: discoverySessions.id })
      .from(discoverySessions)
      .where(eq(discoverySessions.id, row.id))
      .for('update');
    const swipes = await tx
      .select({
        placeId: discoverySwipes.placeId,
        liked: discoverySwipes.liked,
        detailOpened: discoverySwipes.detailOpened,
        superLiked: discoverySwipes.superLiked,
      })
      .from(discoverySwipes)
      .where(eq(discoverySwipes.sessionId, row.id))
      .orderBy(asc(discoverySwipes.position));
    // A replayed request (network retry) finds its swipe already there and adds nothing.
    if (swipes.some((s) => s.placeId === swipe.placeId)) return swipes;
    await tx
      .insert(discoverySwipes)
      .values({ ...swipe, sessionId: row.id, position: swipes.length });
    return [
      ...swipes,
      {
        placeId: swipe.placeId,
        liked: swipe.liked,
        detailOpened: swipe.detailOpened,
        superLiked: swipe.superLiked ?? false,
      },
    ];
  });
}

/** The catalogue's `not_suitable_for` tags each health answer of the trip form rules out. */
const AVOID_BY_CONDITION: Record<string, string[]> = {
  pregnancy: ['femmes-enceintes'],
  // Prudent: someone with reduced mobility may use a wheelchair.
  reduced_mobility: ['mobilite-reduite', 'fauteuil-roulant'],
  vertigo: ['vertige'],
};

/**
 * Words of the free text ("Un besoin spécifique ?") and the tags they rule out. Best effort: a
 * free text cannot be read for sure, so it only adds exclusions (a place left out by mistake
 * costs less than one that does not suit), and the options to tick stay the reliable way.
 */
const AVOID_BY_WORDS: [RegExp, string][] = [
  [/enceinte|grossesse/i, 'femmes-enceintes'],
  [/fauteuil/i, 'fauteuil-roulant'],
  [/mobilit|béquille|bequille/i, 'mobilite-reduite'],
  [/vertige/i, 'vertige'],
  [/\bdos\b|lombai|hernie/i, 'problemes-dos'],
  // Not "coup de cœur" nor "au cœur de la ville".
  [/cardiaque|(?<!(coup de|au|en plein) )c(œ|oe)ur\b/i, 'problemes-cardiaques'],
  [/ne sai[st] pas nager|non[- ]nageur/i, 'non-nageurs'],
  [/mal de mer/i, 'mal-de-mer'],
  [/malvoyant|aveugle/i, 'malvoyants'],
];

/**
 * Ids of the catalogue places the answers rule out, for the itinerary (the swipe reads them from
 * the model catalogue). The user's own imported places are never ruled out: they chose them.
 */
export async function ruledOutPlaceIds(
  db: SessionContext['db'],
  exclusions: Exclusions,
): Promise<Set<string>> {
  const conditions: SQL[] = [];
  if (exclusions.avoid.length > 0) {
    conditions.push(arrayOverlaps(places.notSuitableFor, exclusions.avoid));
  }
  if (exclusions.avoid.includes(WHEELCHAIR))
    conditions.push(eq(places.wheelchairAccessible, false));
  if (exclusions.youngestAge !== null) conditions.push(gt(places.minAge, exclusions.youngestAge));
  if (conditions.length === 0) return new Set();
  const rows = await db
    .select({ id: places.id })
    .from(places)
    .where(and(isNull(places.ownerUserId), or(...conditions)));
  return new Set(rows.map((row) => row.id));
}

/**
 * What the travelers' answers rule out: the health answers ("pregnancy, vertigo, mal au dos")
 * and the youngest age. Asthma has no tag in the catalogue: it rules nothing out.
 */
export function exclusionsOf(
  travelers: { medicalConditions: string | null; ages: unknown } | undefined,
): Exclusions {
  const avoid = new Set<string>();
  for (const part of (travelers?.medicalConditions ?? '').split(',')) {
    const answer = part.trim();
    if (!answer) continue;
    for (const tag of AVOID_BY_CONDITION[answer] ?? []) avoid.add(tag);
    for (const [words, tag] of AVOID_BY_WORDS) if (words.test(answer)) avoid.add(tag);
  }
  const ages = Array.isArray(travelers?.ages)
    ? travelers.ages.filter((age): age is number => typeof age === 'number')
    : [];
  return { avoid: [...avoid], youngestAge: ages.length > 0 ? Math.min(...ages) : null };
}

/** What the deck shows above the cards. */
export function progressOf(state: ModelState) {
  return {
    swipes: state.swipeCount,
    likes: state.likeCount,
    confidence: state.confidence,
    ready: state.ready,
    /** Every swipe allowed, not one like: the deck ends, the apps suggest other criteria. */
    nothingLiked: state.nothingLiked,
    value: state.progress,
  };
}

export type CardOf<Item> = Item & { cityId: number; reason: SwipeReason };

/** Turns the model's picks into cards, in the shape the apps already render. */
export function toCards<Item extends { id: string }>(
  picks: NextCard[],
  itemById: Map<string, Item>,
): CardOf<Item>[] {
  return picks.flatMap((pick) => {
    const item = itemById.get(pick.placeId);
    return item ? [{ ...item, cityId: pick.cityId, reason: pick.reason }] : [];
  });
}

/** The state of a session and its next cards. */
export function advance(
  catalogue: Catalogue,
  input: SessionInput,
  excludeIds: string[],
  count: number,
) {
  const state = computeState(catalogue, input);
  const picks = count > 0 ? nextCards(catalogue, input, state, excludeIds, count) : [];
  return { state, picks };
}

export { proposals };

const KINDS: Record<string, PlaceKind> = {
  activity: 'activité',
  restaurant: 'restaurant',
  hotel: 'hôtel',
};

/**
 * What the AI model is given to write the "Pourquoi {ville}" of a proposed city, and its
 * fingerprint: a text already written is kept while these facts stay the same (a skip elsewhere
 * changes nothing), instead of being written again after every swipe.
 */
export function destinationFacts(
  catalogue: ModelCatalogue,
  session: SessionInput,
  state: ModelState,
  proposal: Proposal,
): { facts: SummaryInput; fingerprint: string } {
  const city = catalogue.cityById.get(proposal.cityId)!;
  const labelOf = (feature: string) => catalogue.labels.get(feature) ?? feature.split(':')[1];
  const placesOf = (ids: string[]) =>
    ids.flatMap((id) => {
      const name = catalogue.cards.get(id)?.locationName;
      const kind = KINDS[catalogue.placeById.get(id)?.category ?? ''];
      return name && kind ? [{ name, kind }] : [];
    });
  const likedPlaces = placesOf(proposal.likedPlaceIds);
  const facts: SummaryInput = {
    city: city.name,
    country: city.country,
    userTastes: topTastes(catalogue, session.swipes, state.preferences).map(({ feature }) => ({
      feature,
      label: labelOf(feature),
      share: featureShare(catalogue, city.id, feature),
    })),
    cityTastes: proposal.tastes.map((taste) => ({ ...taste, label: labelOf(taste.feature) })),
    tempHighC: proposal.tempHighC,
    month: session.constraints.month,
    likedNames: likedPlaces.map((place) => place.name),
    likedPlaces,
    suggestedPlaces: placesOf(proposal.suggestedPlaceIds),
  };
  const fingerprint = createHash('sha256').update(JSON.stringify(facts)).digest('base64url');
  return { facts, fingerprint: fingerprint.slice(0, 22) };
}

/** The constraints as typed by the user: dates (YYYY-MM-DD), stay length and budget. */
export interface ConstraintsInput {
  startDate: string | null;
  endDate: string | null;
  durationDays: number | null;
  budgetEur: number | null;
  departure: DiscoveryConstraints['departure'];
  /** Picked on the home page; the city implies its country. */
  country: string | null;
  cityId: number | null;
}

/** Days of a stay from its first to its last day, both included. */
export function stayDays(startDate: string, endDate: string): number {
  const day = 86_400_000;
  return Math.round((Date.parse(endDate) - Date.parse(startDate)) / day) + 1;
}

/**
 * The constraints the model reads: the travel month comes from the departure date, the length of
 * the stay from the two dates when both are known, else from the length typed.
 */
export function cleanConstraints(input: ConstraintsInput): DiscoveryConstraints {
  const { startDate, endDate } = input;
  return {
    startDate,
    endDate,
    month: startDate ? Number(startDate.slice(5, 7)) : null,
    durationDays: startDate && endDate ? stayDays(startDate, endDate) : input.durationDays,
    budgetEur: input.budgetEur,
    departure: input.departure,
    country: input.country,
    cityId: input.cityId,
  };
}

/** Quiz answers as the model reads them, or null when the user skipped the quiz. */
export function toQuiz(
  row:
    { landscapes: string[]; vibes: string[]; travelWith: string[]; climates: string[] } | undefined,
): DiscoveryQuiz | null {
  if (!row) return null;
  const quiz = {
    landscapes: row.landscapes,
    vibes: row.vibes,
    travelWith: row.travelWith,
    climates: row.climates,
  };
  return Object.values(quiz).some((answers) => answers.length > 0) ? quiz : null;
}

/** Who travels and how, asked before the swipe with the constraints. */
export interface TravelersInput {
  numberOfPeople: number;
  ages: number[];
  intensity: 'chill' | 'balanced' | 'intense';
  /** "id, id, free text", as the trip form stores them; empty when nothing to say. */
  dietaryRestrictions: string;
  medicalConditions: string;
}

/** The trip columns filled in from the answers given before the swipe. */
export interface TripPrefill {
  startDate?: string;
  durationDays?: number;
  averagePrice?: 'budget' | 'mid' | 'premium';
  numberOfPeople?: number;
  ages?: number[];
  intensity?: TravelersInput['intensity'];
  dietaryRestrictions?: string | null;
  medicalConditions?: string | null;
}

/**
 * What the answers before the swipe set on the trip. Each answer given replaces the trip's
 * value. Health and dietary answers are only kept for signed-in users (GDPR art. 9: no account,
 * no consent); null, not undefined, so a value saved before is cleared too.
 */
export function tripPrefill(
  constraints: Pick<DiscoveryConstraints, 'startDate' | 'durationDays' | 'budgetEur'>,
  travelers: TravelersInput | undefined,
  isSignedIn: boolean,
): TripPrefill {
  const prefill: TripPrefill = {};
  if (constraints.startDate) prefill.startDate = constraints.startDate;
  if (constraints.durationDays) prefill.durationDays = constraints.durationDays;
  if (constraints.budgetEur) {
    prefill.averagePrice = averagePriceFor(constraints.budgetEur, constraints.durationDays);
  }
  if (travelers) {
    prefill.numberOfPeople = travelers.numberOfPeople;
    prefill.ages = travelers.ages;
    prefill.intensity = travelers.intensity;
    prefill.dietaryRestrictions = isSignedIn ? travelers.dietaryRestrictions || null : null;
    prefill.medicalConditions = isSignedIn ? travelers.medicalConditions || null : null;
  }
  return prefill;
}

/** Trip budget level derived from a budget in euros per person (for the trip form). */
export function averagePriceFor(
  budgetEur: number,
  durationDays: number | null,
): 'budget' | 'mid' | 'premium' {
  const perDay = budgetEur / (durationDays ?? 4);
  if (perDay < 90) return 'budget';
  if (perDay < 180) return 'mid';
  return 'premium';
}
