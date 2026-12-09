/**
 * Persona simulator: plays whole swipe sessions against a catalogue and measures how often the
 * destination found is the persona's true favourite. Every version of the algorithm must do at
 * least as well as the previous one (thresholds in simulator.test.ts); the script
 * `src/scripts/simulate-destination.ts` runs it on a real catalogue.
 */

import { type DiscoveryItem, recommend, type SwipeRecord } from './algorithm.js';
import {
  buildCatalogue,
  type Catalogue,
  computeState,
  type Constraints,
  createRandom,
  type ModelCity,
  type ModelPlace,
  nextCards,
  type Observation,
  proposals,
  type Quiz,
} from './model.js';

export interface Persona {
  name: string;
  /** Probability that this persona likes the place. */
  likes: (place: ModelPlace, city: ModelCity) => number;
  quiz?: Quiz | null;
  constraints?: Constraints;
}

export const NO_CONSTRAINTS: Constraints = {
  month: null,
  durationDays: null,
  budgetEur: null,
  departure: null,
};

/** Likes `inside` of the cards of one city and `outside` of the others. */
export function cityPersona(city: ModelCity, inside: number, outside: number): Persona {
  return {
    name: `${city.name} ${inside * 100}/${outside * 100}`,
    likes: (_place, placeCity) => (placeCity.id === city.id ? inside : outside),
  };
}

/** Likes `inside` of the places with one of `features`, `outside` of the others. */
export function tastePersona(
  features: string[],
  inside: number,
  outside: number,
  quiz: Quiz | null = null,
): Persona {
  const wanted = new Set(features);
  return {
    name: `${features.join('+')} ${inside * 100}/${outside * 100}${quiz ? ' + quiz' : ''}`,
    likes: (place) => (place.features.some((f) => wanted.has(f)) ? inside : outside),
    quiz,
  };
}

/** Share of each city's cards the persona likes, on average. */
export function cityRates(catalogue: Catalogue, persona: Persona): Map<number, number> {
  return new Map(
    catalogue.cities
      .filter((city) => city.places.length >= 5)
      .map((city) => [
        city.id,
        city.places.reduce((sum, place) => sum + persona.likes(place, city), 0) /
          city.places.length,
      ]),
  );
}

/**
 * The cities to find: the one whose cards the persona likes most, and those within 2 points of
 * it (a persona who loves the sea has several favourites).
 */
export function favouriteCities(catalogue: Catalogue, persona: Persona): Set<number> {
  const rates = cityRates(catalogue, persona);
  const best = Math.max(...rates.values());
  return new Set([...rates].filter(([, rate]) => rate >= best - 0.02).map(([id]) => id));
}

export interface SessionOutcome {
  /** Cities proposed, best first. */
  proposed: number[];
  swipes: number;
}

/** One session with the Bayesian model, until it is sure (or 40 swipes). */
export function playModelSession(
  catalogue: Catalogue,
  persona: Persona,
  seed: string,
): SessionOutcome {
  const random = createRandom(`persona:${seed}`);
  const session = {
    swipes: [] as Observation[],
    constraints: persona.constraints ?? NO_CONSTRAINTS,
    quiz: persona.quiz ?? null,
    vetoedCityIds: [] as number[],
    seed,
  };
  // Three cards wait in the deck, as in the apps: each new card is chosen without the answers
  // to the two in front of it.
  let state = computeState(catalogue, session);
  const deck = nextCards(catalogue, session, state, [], 3);
  while (!state.ready && deck.length > 0) {
    const card = deck.shift()!;
    const place = catalogue.placeById.get(card.placeId)!;
    const city = catalogue.cityById.get(place.cityId)!;
    session.swipes.push({
      placeId: place.id,
      liked: random() < persona.likes(place, city),
      detailOpened: false,
    });
    state = computeState(catalogue, session);
    deck.push(
      ...nextCards(
        catalogue,
        session,
        state,
        deck.map((c) => c.placeId),
        1,
      ),
    );
  }
  return {
    proposed: proposals(catalogue, session, state).map((p) => p.cityId),
    swipes: session.swipes.length,
  };
}

/**
 * One session with the first algorithm, as the older clients play it: cities in turn, the
 * result at the 10th like.
 */
export function playLegacySession(
  catalogue: Catalogue,
  persona: Persona,
  seed: string,
): SessionOutcome {
  const random = createRandom(`persona:${seed}`);
  const items = new Map<string, DiscoveryItem>();
  const buckets = catalogue.cities.map((city) =>
    [...city.places]
      .sort(() => random() - 0.5)
      .map((place) => {
        const item: DiscoveryItem = {
          id: place.id,
          locationName: null,
          url: place.id,
          mainMediaUrl: '',
          carousselUrls: null,
          description: null,
          country: city.country,
          city: city.name,
          coordinates: null,
          tags: {
            category: place.category,
            subcategory: place.features.map((f) => f.split(':')[1]),
          },
        };
        items.set(place.id, item);
        return place;
      }),
  );
  buckets.sort(() => random() - 0.5);
  const order: ModelPlace[] = [];
  for (let i = 0; order.length < catalogue.placeById.size; i++) {
    for (const bucket of buckets) if (bucket[i]) order.push(bucket[i]);
  }
  const history: SwipeRecord[] = [];
  let likes = 0;
  for (const place of order) {
    if (likes >= 10 || history.length >= 60) break;
    const city = catalogue.cityById.get(place.cityId)!;
    const liked = random() < persona.likes(place, city);
    if (liked) likes++;
    history.push({ item: items.get(place.id)!, liked, viewDurationMs: null });
  }
  const result = recommend(history, [...items.values()], 3);
  const idOf = new Map(catalogue.cities.map((city) => [`${city.name}|${city.country}`, city.id]));
  return {
    proposed: result.destinations.map((d) => idOf.get(`${d.city}|${d.country}`)!),
    swipes: history.length,
  };
}

export interface Evaluation {
  persona: string;
  /** Share of sessions where the first city proposed is a favourite. */
  top1: number;
  /** Share where a favourite is among the 3 proposed. */
  top3: number;
  meanSwipes: number;
}

export function evaluate(
  catalogue: Catalogue,
  persona: Persona,
  runs: number,
  play: typeof playModelSession = playModelSession,
): Evaluation {
  const favourites = favouriteCities(catalogue, persona);
  let top1 = 0;
  let top3 = 0;
  let swipes = 0;
  for (let run = 0; run < runs; run++) {
    const outcome = play(catalogue, persona, `${persona.name}:${run}`);
    if (favourites.has(outcome.proposed[0])) top1++;
    if (outcome.proposed.some((id) => favourites.has(id))) top3++;
    swipes += outcome.swipes;
  }
  return { persona: persona.name, top1: top1 / runs, top3: top3 / runs, meanSwipes: swipes / runs };
}

/** How often each city comes first for a persona with no preference (40 % likes everywhere). */
export function neutralSpread(
  catalogue: Catalogue,
  runs: number,
  play: typeof playModelSession = playModelSession,
): { maxShare: number; uniformShare: number } {
  const persona: Persona = { name: 'neutre', likes: () => 0.4 };
  const firsts = new Map<number, number>();
  for (let run = 0; run < runs; run++) {
    const first = play(catalogue, persona, `neutre:${run}`).proposed[0];
    firsts.set(first, (firsts.get(first) ?? 0) + 1);
  }
  const eligible = catalogue.cities.filter((city) => city.places.length >= 5).length;
  return { maxShare: Math.max(...firsts.values()) / runs, uniformShare: 1 / eligible };
}

// ─── Synthetic catalogue ──────────────────────────────────────────────────────

const SYNTHETIC_THEMES = [
  'theme:plage',
  'theme:musees',
  'theme:nature',
  'theme:fete',
  'theme:gastronomie',
  'theme:architecture',
  'theme:randonnee',
  'theme:shopping',
];
const SYNTHETIC_COUNTRIES = ['France', 'Italie', 'Espagne', 'Portugal', 'Grèce'];
const SYNTHETIC_CATEGORIES = ['hotel', 'restaurant', 'activity'] as const;

/**
 * A small catalogue with a known answer, for the tests: 8 cities in 5 countries, each with 12
 * places of 3 categories. Most places of a city carry its own theme; a city has one ambiance.
 */
export function syntheticCatalogue(): Catalogue {
  const random = createRandom('synthetic');
  const cities: ModelCity[] = SYNTHETIC_THEMES.map((theme, index) => ({
    id: index + 1,
    name: `Ville ${index + 1}`,
    country: SYNTHETIC_COUNTRIES[index % SYNTHETIC_COUNTRIES.length],
    profile: {
      settings: [index % 2 === 0 ? 'coastal' : 'urban'],
      tempHighC: Array.from(
        { length: 12 },
        (_, month) => 12 + index + (month > 4 && month < 9 ? 12 : 0),
      ),
      // City 1 is closed in winter.
      seasonMonths: index === 0 ? [5, 6, 7, 8, 9] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      dailyCostEur: 60 + index * 25,
      travelHours: { paris: 1 + index },
    },
    places: [],
  }));
  for (const city of cities) {
    const own = SYNTHETIC_THEMES[city.id - 1];
    const ambiance = city.id % 2 === 0 ? 'ambiance:calme' : 'ambiance:festif';
    for (let n = 0; n < 12; n++) {
      const other = SYNTHETIC_THEMES[Math.floor(random() * SYNTHETIC_THEMES.length)];
      city.places.push({
        id: `${city.id}-${n}`,
        cityId: city.id,
        category: SYNTHETIC_CATEGORIES[n % 3],
        features: [...new Set([n < 9 ? own : other, ambiance])],
        rating: 3.5 + random(),
        reviews: null,
      });
    }
  }
  return buildCatalogue(cities);
}
