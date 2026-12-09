import {
  type DiscoveryConstraints,
  type DiscoveryQuiz,
  schema,
  type SwipeReason,
} from '@seego/database';
import { TRPCError } from '@trpc/server';
import { asc, eq } from 'drizzle-orm';
import type { Context } from '../../trpc/context.js';
import { callerIdentities } from '../tripAccess.js';
import { getModelCatalogue } from './catalogue.js';
import {
  type Catalogue,
  computeState,
  type ModelState,
  nextCards,
  type NextCard,
  progressValue,
  proposals,
  type SessionInput,
} from './model.js';

const { discoverySessions, discoverySwipes } = schema;

type SessionContext = Pick<Context, 'db' | 'user' | 'guestId'>;

export type SessionRow = typeof discoverySessions.$inferSelect;

const SESSION_NOT_FOUND = "Cette session de swipe n'existe pas ou n'est plus la tienne.";

/** The caller's session and its swipes in order, or NOT_FOUND. */
export async function loadSession(
  ctx: SessionContext,
  sessionId: string,
): Promise<{ row: SessionRow; input: SessionInput; catalogue: Catalogue }> {
  const [row] = await ctx.db
    .select()
    .from(discoverySessions)
    .where(eq(discoverySessions.id, sessionId));
  if (!row || !callerIdentities(ctx).includes(row.userId)) {
    throw new TRPCError({ code: 'NOT_FOUND', message: SESSION_NOT_FOUND });
  }
  const [swipes, catalogue] = await Promise.all([
    ctx.db
      .select({
        placeId: discoverySwipes.placeId,
        liked: discoverySwipes.liked,
        detailOpened: discoverySwipes.detailOpened,
      })
      .from(discoverySwipes)
      .where(eq(discoverySwipes.sessionId, row.id))
      .orderBy(asc(discoverySwipes.position)),
    getModelCatalogue(ctx.db),
  ]);
  return { row, input: toSessionInput(row, swipes), catalogue };
}

export function toSessionInput(
  row: Pick<SessionRow, 'id' | 'constraints' | 'quiz' | 'vetoedCityIds'>,
  swipes: SessionInput['swipes'],
): SessionInput {
  return {
    swipes,
    constraints: row.constraints,
    quiz: row.quiz,
    vetoedCityIds: row.vetoedCityIds,
    seed: row.id,
  };
}

/** What the deck shows above the cards. */
export function progressOf(state: ModelState) {
  return {
    swipes: state.swipeCount,
    likes: state.likeCount,
    confidence: state.confidence,
    ready: state.ready,
    value: progressValue(state),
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
    | { landscapes: string[]; vibes: string[]; travelWith: string[]; climates: string[] }
    | undefined,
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
