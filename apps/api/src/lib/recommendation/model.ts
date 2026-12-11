/**
 * Destination model: finds THE city a traveller prefers, from swipes on places.
 *
 * Pure logic, no database. Each call rebuilds the whole state from the session's swipes
 * (40 at most), so the server keeps nothing in memory between two cards.
 *
 * 1. Filter. Cities outside the season, the budget or the travel time allowed by the trip
 *    length are never shown. When fewer than 3 cities remain, the filters are relaxed (travel
 *    time first, then budget, then season) and the result says so.
 * 2. Tastes. Each place is described by features (themes, ambiance, cuisine, hotel style, price
 *    level, location, and the setting of its city: coast, city, nature, countryside). Comfort
 *    amenities and the place category are left out: they describe the imported content, not the
 *    destination. A preference per feature is the log-odds of liking a place with it, against the
 *    user's own like rate, with the quiz answers as a head start.
 * 3. City estimate. A Beta distribution of the share of the city's cards the user likes. Its
 *    starting point comes from the tastes learnt on the OTHER cities' swipes, weighted like K
 *    swipes; the swipes on the city itself then take over. A skip lowers the estimate, it never
 *    eliminates the city: only "Pas cette ville" does.
 * 4. Next card. Thompson sampling, top-two: a city drawn from the estimates, and half of the time
 *    its closest rival, so the swipes settle "which of the 2 or 3 best". In that city, the most
 *    representative place not shown yet, in a category not seen yet. While the destination is to
 *    find, the first 10 cards are touristic activities (an activity says which city, a restaurant
 *    or a hotel mostly says which style), then about one card in two.
 * 5. Stop. When the best ranked city holds at least 20 % of the likes and 4 of them (15 swipes
 *    at least, 50 at most: past that, the result says the user is still hesitating). With the city
 *    picked, the swipe learns the tastes instead: it stops once they are known (15 swipes, 6
 *    likes with a restaurant and an activity, the same 3 main tastes over the last 5 swipes) or
 *    at 30 swipes.
 * 6. Result. The cities ranked by a prudent estimate (the estimate minus its uncertainty): a city
 *    proven by several likes comes before one liked once, whose estimate is still mostly a guess.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export type ModelCategory = 'hotel' | 'restaurant' | 'activity';

export interface ModelPlace {
  id: string;
  cityId: number;
  category: ModelCategory;
  /** `kind:slug` features, the city's settings (`decor:coast`…) included. */
  features: string[];
  /** Out of 5, null when unknown. */
  rating: number | null;
  /** Number of reviews behind the rating: how touristic the place is. Null when unknown. */
  reviews: number | null;
  /** Who the place does not suit (`femmes-enceintes`, `vertige`…), from the catalogue. */
  notSuitableFor?: string[];
  /** Youngest age allowed (activities), null when none. */
  minAge?: number | null;
  /** False when a wheelchair cannot get in; null when unknown. */
  wheelchairAccessible?: boolean | null;
}

export interface CityProfile {
  settings: string[];
  tempHighC: number[];
  seasonMonths: number[];
  dailyCostEur: number;
  travelHours: Record<string, number>;
}

export interface ModelCity {
  id: number;
  name: string;
  country: string;
  profile: CityProfile | null;
  /** Photo of the city shown on the result; absent for some cities. */
  photoUrl?: string | null;
  places: ModelPlace[];
}

export interface Constraints {
  month: number | null;
  durationDays: number | null;
  budgetEur: number | null;
  departure: string | null;
  /** The country picked on the home page: only its cities are in play. */
  country?: string | null;
  /** The city picked on the home page: the destination is set, the swipe picks the places. */
  cityId?: number | null;
}

export interface Quiz {
  landscapes: string[];
  vibes: string[];
  travelWith: string[];
  climates: string[];
}

export interface Observation {
  placeId: string;
  liked: boolean;
  detailOpened: boolean;
  /** A like the user insisted on (always with `liked`): it weighs `superLikeWeight` likes. */
  superLiked?: boolean;
}

/** What the travelers' answers rule out: those places are never shown nor suggested. */
export interface Exclusions {
  /** `not_suitable_for` tags of the catalogue to avoid (`femmes-enceintes`…). */
  avoid: string[];
  /** The youngest traveler: activities from an older age are left out. */
  youngestAge: number | null;
}

export interface SessionInput {
  swipes: Observation[];
  constraints: Constraints;
  quiz: Quiz | null;
  vetoedCityIds: number[];
  exclusions?: Exclusions;
  /** Seeds the random draws: the same session state always gives the same answer. */
  seed: string;
}

export type CardReason = 'best' | 'rival' | 'explore';

export interface Catalogue {
  cities: ModelCity[];
  cityById: Map<number, ModelCity>;
  placeById: Map<string, ModelPlace>;
  /** Rarity weight of each feature (inverse frequency, average 1). */
  rarity: Map<string, number>;
  /** Each city's taste profile: share of its places with the feature × its rarity. */
  cityTastes: Map<number, Map<string, number>>;
  /** Display label of each feature (French), filled by the loader. */
  labels: Map<string, string>;
}

export type RelaxedFilter = 'travel' | 'budget' | 'season';

export interface CityEstimate {
  cityId: number;
  /** Starting point given by the tastes, before the city's own swipes. */
  priorMean: number;
  alpha: number;
  beta: number;
  /** Estimated share of this city's cards the user likes. */
  mean: number;
  /** Probability that this city is the user's best. */
  pBest: number;
  /** Prudent estimate the cities are ranked by: `mean` minus `prudence` standard deviations. */
  score: number;
  likes: number;
  skips: number;
}

export interface ModelState {
  eligibleCityIds: number[];
  relaxed: RelaxedFilter[];
  /** Eligible cities, best first (by prudent estimate, then estimate). */
  estimates: CityEstimate[];
  /** Feature preferences learnt from every swipe (log-odds against the user's like rate). */
  preferences: Map<string, number>;
  swipeCount: number;
  likeCount: number;
  /**
   * Likes outside the cities the user said no to: the shares of the stop rule are taken of
   * these. A city turned down does not keep its likes as votes against the others.
   */
  likesInPlay: number;
  confidence: number;
  /**
   * The city that holds enough of the likes to be proposed as THE destination (the city picked
   * once its tastes are known), null while none does.
   */
  confirmedCityId: number | null;
  /** The best ranked city, and the likes it still needs there to be confirmed. */
  closest: { cityId: number; missingLikes: number } | null;
  /** Progress towards the stop, from 0 to 1, for the progress bar. */
  progress: number;
  ready: boolean;
}

// ─── Parameters ───────────────────────────────────────────────────────────────

export const MODEL_VERSION = 'bayes-1';

export const PARAMS = {
  /** Weight of the taste-based starting point of a city, in swipes, until it can be estimated. */
  cityPriorStrength: 5,
  /** Bounds of that weight once estimated from the swipes. */
  priorStrengthRange: [2, 40] as [number, number],
  /** Cities with swipes needed before the weight is estimated. */
  empiricalMinCities: 5,
  /**
   * Use the estimated weight (false: always `cityPriorStrength`). Off: combined with the
   * leave-one-out tastes, it stopped early on the wrong city in the persona simulations.
   */
  empiricalPrior: false,
  /** Pseudo-swipes pulling each feature towards the user's like rate. */
  featurePriorStrength: 2,
  /** The tastes that set a city's starting point ignore that city's own swipes. */
  leaveOneOut: true,
  /** Pseudo-likes given by a quiz answer to each of its features. */
  quizPseudoLikes: 1,
  /** How strongly the tastes move a city's starting point (log-odds per unit of preference). */
  tasteGain: 1.5,
  /** Log-odds added (or removed) when the month's temperature matches the climate wanted. */
  climateBonus: 0.4,
  /** A like after opening the details counts more; a skip after it counts less. */
  detailLikeWeight: 1.25,
  detailSkipWeight: 0.5,
  /**
   * A super like weighs this many likes in the estimates and the tastes. It is still one like
   * for the stop rule (`minCityLikes`): it ranks its city higher, it does not end the session.
   * Simulated on the real catalogue (personas super liking 30 % of the likes they love, 5 % of
   * the others): favourite city first 43.8 % at 3, against 41.1 % at 1 (no effect), 42.4 % at 2
   * and 43.7 % at 4; 28 % instead of 24.6 % for the personas hard to read.
   */
  superLikeWeight: 3,
  /** Bounds of the category correction (a user who skips most hotels…). */
  categoryWeightRange: [0.5, 1.5] as const,
  /**
   * Standard deviations taken off a city's estimate to rank it. Ranking by the probability of
   * being the best put a city liked once (1 card, still uncertain) before one liked 4 times.
   */
  prudence: 1,
  /**
   * Two cities closer than this (share of cards liked) are as good as each other: the result is
   * "sure" when no other city is better than the first by more than that.
   */
  indifference: 0.05,
  minSwipes: 15,
  maxSwipes: 50,
  /**
   * The destination proposed holds at least this share of the likes, and this many likes: one
   * like does not make a destination. 20 % is about twice what a city gets when the likes are
   * spread over the 7 to 10 cities shown. Simulated: 4 likes rather than 3 finds the persona's
   * favourite more often (synthetic catalogue 3.60 vs 3.33 out of 4 personas, the first
   * algorithm 3.30), for about 7 more swipes on the real one.
   */
  minLikeShare: 0.2,
  minCityLikes: 4,
  /** The 2 alternatives proposed with it. */
  altLikeShare: 0.1,
  altCityLikes: 2,
  /**
   * City picked: the tastes are known after this many swipes and likes, a restaurant and an
   * activity liked, and the same 3 main tastes over the last `tasteStableOver` swipes. At 8
   * swipes the persona's taste was among the 3 found 1 time in 3; with this rule, 3 times in 4.
   */
  tasteMinSwipes: 15,
  tasteMinLikes: 6,
  tasteStableOver: 5,
  tasteMaxSwipes: 30,
  monteCarloDraws: 1000,
  /** Share of cards given to the rival of the city drawn first. */
  rivalShare: 0.5,
  /**
   * Destination to find: the first cards are activities (when the city has some left), the
   * touristic and typical ones first, then about this share of the cards. Simulated on the real
   * catalogue: the personas' favourite city found 1.92 times out of 4 instead of 1.48 (0.92
   * instead of 0.60 for personas who like restaurants and hotels less). Counting the skips of
   * restaurants and hotels half against their city was simulated too and dropped: the category
   * correction of `weighSwipes` already covers it, halving them lost information.
   */
  openingActivities: 10,
  activityShare: 0.5,
  /** A city needs this many active places to be proposed. */
  minPlaces: 5,
  /** Budget tolerance before a city is filtered out. */
  budgetTolerance: 1.15,
  /** Trip length assumed for the budget filter when the duration is not given. */
  defaultDurationDays: 4,
};

/** Features each quiz answer gives a head start to. */
export const QUIZ_FEATURES: Record<string, Record<string, string[]>> = {
  landscapes: {
    city: ['decor:city', 'theme:visite-ville'],
    coast: ['decor:coast', 'theme:plage-mer', 'loc:bord-de-plage', 'loc:vue-mer'],
    nature: ['decor:nature', 'theme:nature-paysages'],
    countryside: ['decor:countryside'],
  },
  vibes: {
    culture: ['theme:culture-musees', 'theme:monuments-histoire', 'theme:visite-ville'],
    food: [
      'theme:gastronomie',
      'cuisine:gastronomique',
      'cuisine:locale-traditionnelle',
      'ambiance:traditionnelle',
    ],
    outdoor: ['theme:nature-paysages', 'theme:sport-aventure', 'theme:excursion-journee'],
    relax: ['theme:bien-etre', 'ambiance:calme', 'hotel:charme'],
    nightlife: ['theme:vie-nocturne', 'ambiance:branchee', 'cuisine:bar-vins'],
  },
  travelWith: {
    family: ['theme:famille-enfants', 'ambiance:familiale', 'hotel:familial'],
    couple: ['ambiance:romantique'],
    friends: ['ambiance:conviviale'],
  },
};

/** Temperature (°C, monthly average high) of each quiz climate. */
export function climateOf(tempHighC: number): 'warm' | 'mild' | 'cold' {
  if (tempHighC >= 25) return 'warm';
  if (tempHighC >= 16) return 'mild';
  return 'cold';
}

// ─── Small maths ──────────────────────────────────────────────────────────────

const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const clamp = (x: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, x));

/** Deterministic PRNG (mulberry32) seeded from a string. */
export function createRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(random: () => number): number {
  const u = 1 - random();
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Fast draw from a Beta, by its normal approximation (same mean and variance): the model draws
 * thousands per swipe, and the exact shape of the tails does not change which city comes first.
 */
function betaApprox(estimate: { alpha: number; beta: number }, random: () => number): number {
  const n = estimate.alpha + estimate.beta;
  const mean = estimate.alpha / n;
  const sd = Math.sqrt((mean * (1 - mean)) / (n + 1));
  return mean + sd * normal(random);
}

// ─── Catalogue ────────────────────────────────────────────────────────────────

/** Indexes the catalogue and computes feature rarity and city taste profiles. */
export function buildCatalogue(cities: ModelCity[]): Catalogue {
  const kept = cities.filter((city) => city.places.length > 0);
  const placeById = new Map<string, ModelPlace>();
  const counts = new Map<string, number>();
  let total = 0;
  for (const city of kept) {
    for (const place of city.places) {
      placeById.set(place.id, place);
      total++;
      for (const feature of new Set(place.features)) {
        counts.set(feature, (counts.get(feature) ?? 0) + 1);
      }
    }
  }
  const raw = new Map(
    [...counts].map(([feature, count]) => [feature, Math.log((total + 1) / (count + 1))]),
  );
  const meanRaw = raw.size ? [...raw.values()].reduce((a, b) => a + b, 0) / raw.size : 1;
  const rarity = new Map(
    [...raw].map(([feature, value]) => [feature, meanRaw > 0 ? value / meanRaw : 1]),
  );

  const cityTastes = new Map<number, Map<string, number>>();
  for (const city of kept) {
    const shares = new Map<string, number>();
    for (const place of city.places) {
      for (const feature of new Set(place.features)) {
        shares.set(feature, (shares.get(feature) ?? 0) + 1);
      }
    }
    cityTastes.set(
      city.id,
      new Map(
        [...shares].map(([feature, n]) => [
          feature,
          (n / city.places.length) * (rarity.get(feature) ?? 1),
        ]),
      ),
    );
  }

  return {
    cities: kept,
    cityById: new Map(kept.map((city) => [city.id, city])),
    placeById,
    rarity,
    cityTastes,
    labels: new Map(),
  };
}

// ─── Filters ──────────────────────────────────────────────────────────────────

/** Longest one-way trip worth it for a stay of `days` days, in hours. */
export function maxTravelHours(days: number): number {
  if (days <= 2) return 3.5;
  if (days <= 3) return 4.5;
  if (days <= 5) return 6;
  return 10;
}

function passes(city: ModelCity, constraints: Constraints, filter: RelaxedFilter): boolean {
  const profile = city.profile;
  if (!profile) return true; // no profile yet: never filtered out
  switch (filter) {
    case 'season':
      return constraints.month === null || profile.seasonMonths.includes(constraints.month);
    case 'budget': {
      if (constraints.budgetEur === null) return true;
      const days = constraints.durationDays ?? PARAMS.defaultDurationDays;
      return profile.dailyCostEur * days <= constraints.budgetEur * PARAMS.budgetTolerance;
    }
    case 'travel': {
      if (constraints.departure === null) return true;
      const hours = profile.travelHours[constraints.departure];
      if (hours === undefined) return true;
      // The departure city itself is not a trip.
      if (hours === 0) return false;
      return constraints.durationDays === null || hours <= maxTravelHours(constraints.durationDays);
    }
  }
}

/** Cities with enough places to be swiped and proposed. */
export function playableCities(catalogue: Catalogue): ModelCity[] {
  return catalogue.cities.filter((city) => city.places.length >= PARAMS.minPlaces);
}

/**
 * Cities that can be proposed, within the country or city picked if any, relaxing the filters
 * while fewer than 3 remain (or fewer than the cities of that country).
 */
export function eligibleCities(
  catalogue: Catalogue,
  constraints: Constraints,
  vetoedCityIds: number[],
): { cities: ModelCity[]; relaxed: RelaxedFilter[] } {
  const vetoed = new Set(vetoedCityIds);
  const { country, cityId } = constraints;
  const base = playableCities(catalogue).filter(
    (city) =>
      !vetoed.has(city.id) &&
      (cityId == null || city.id === cityId) &&
      (country == null || city.country === country),
  );
  if (base.length === 0) return { cities: [], relaxed: [] };
  const wanted = Math.min(3, base.length);
  // Only the filters the user set: relaxing one that was never asked means nothing.
  const asked: Record<RelaxedFilter, boolean> = {
    travel: constraints.departure !== null,
    budget: constraints.budgetEur !== null,
    season: constraints.month !== null,
  };
  const order = (['travel', 'budget', 'season'] as const).filter((filter) => asked[filter]);
  for (let relaxedCount = 0; relaxedCount <= order.length; relaxedCount++) {
    const active = order.slice(relaxedCount);
    const cities = base.filter((city) =>
      active.every((filter) => passes(city, constraints, filter)),
    );
    if (cities.length >= wanted || relaxedCount === order.length) {
      return { cities, relaxed: order.slice(0, relaxedCount) };
    }
  }
  return { cities: base, relaxed: order };
}

// ─── Tastes ───────────────────────────────────────────────────────────────────

interface Counts {
  likes: number;
  skips: number;
}

interface WeightedSwipe {
  place: ModelPlace;
  liked: boolean;
  weight: number;
}

/**
 * Weight of each swipe. The category is the user's own bias, not a city's: someone who skips
 * most hotels should not see a city fall because its card was a hotel.
 */
function weighSwipes(catalogue: Catalogue, swipes: Observation[]): WeightedSwipe[] {
  const known = swipes.flatMap((swipe) => {
    const place = catalogue.placeById.get(swipe.placeId);
    return place ? [{ ...swipe, place }] : [];
  });
  const likes = known.filter((s) => s.liked).length;
  const base = (likes + 1) / (known.length + 2);
  const byCategory = new Map<ModelCategory, Counts>();
  for (const { place, liked } of known) {
    const counts = byCategory.get(place.category) ?? { likes: 0, skips: 0 };
    if (liked) counts.likes++;
    else counts.skips++;
    byCategory.set(place.category, counts);
  }
  return known.map(({ place, liked, detailOpened, superLiked }) => {
    const counts = byCategory.get(place.category)!;
    const rate = (counts.likes + 2 * base) / (counts.likes + counts.skips + 2);
    let weight = liked
      ? clamp(base / rate, PARAMS.categoryWeightRange)
      : clamp((1 - base) / (1 - rate), PARAMS.categoryWeightRange);
    if (detailOpened) weight *= liked ? PARAMS.detailLikeWeight : PARAMS.detailSkipWeight;
    if (liked && superLiked) weight *= PARAMS.superLikeWeight;
    return { place, liked, weight };
  });
}

function quizPseudoLikes(quiz: Quiz | null): Map<string, number> {
  const pseudo = new Map<string, number>();
  if (!quiz) return pseudo;
  for (const [question, options] of Object.entries(QUIZ_FEATURES)) {
    const answers = (quiz as unknown as Record<string, string[]>)[question] ?? [];
    for (const answer of answers) {
      for (const feature of options[answer] ?? []) {
        pseudo.set(feature, (pseudo.get(feature) ?? 0) + PARAMS.quizPseudoLikes);
      }
    }
  }
  return pseudo;
}

function addCounts(target: Map<string, Counts>, swipe: WeightedSwipe, sign: 1 | -1) {
  for (const feature of new Set(swipe.place.features)) {
    const counts = target.get(feature) ?? { likes: 0, skips: 0 };
    if (swipe.liked) counts.likes += sign * swipe.weight;
    else counts.skips += sign * swipe.weight;
    target.set(feature, counts);
  }
}

/** Log-odds of liking a place with each feature, against the like rate `base`. */
function preferencesFrom(
  counts: Map<string, Counts>,
  pseudo: Map<string, number>,
  base: number,
): Map<string, number> {
  const a = PARAMS.featurePriorStrength;
  const prefs = new Map<string, number>();
  const features = new Set([...counts.keys(), ...pseudo.keys()]);
  for (const feature of features) {
    const { likes, skips } = counts.get(feature) ?? { likes: 0, skips: 0 };
    const extra = pseudo.get(feature) ?? 0;
    const pLike =
      (Math.max(0, likes) + extra + a * base) /
      (Math.max(0, likes) + extra + Math.max(0, skips) + a);
    prefs.set(feature, logit(pLike) - logit(base));
  }
  return prefs;
}

/** How much a city matches the preferences: weighted mean over its taste profile. */
function tasteMatch(tastes: Map<string, number> | undefined, prefs: Map<string, number>): number {
  if (!tastes) return 0;
  let num = 0;
  let den = 0;
  for (const [feature, weight] of tastes) {
    num += weight * (prefs.get(feature) ?? 0);
    den += weight;
  }
  return den > 0 ? num / den : 0;
}

function climateShift(city: ModelCity, constraints: Constraints, quiz: Quiz | null): number {
  if (!quiz?.climates.length || constraints.month === null || !city.profile) return 0;
  const temp = city.profile.tempHighC[constraints.month - 1];
  if (temp === undefined) return 0;
  return quiz.climates.includes(climateOf(temp)) ? PARAMS.climateBonus : -PARAMS.climateBonus;
}

/**
 * Weight of a city's starting point, estimated from how much the user's like rate varies from one
 * city to another (beta-binomial method of moments). A user who likes about as much everywhere
 * gets tight starting points, so one city that stands out is soon "sure"; a user whose likes vary
 * a lot keeps wide ones. `cityPriorStrength` until there is enough data.
 */
export function empiricalPriorStrength(swipesByCity: WeightedSwipe[][]): number {
  const rows = swipesByCity
    .map((swipes) => {
      let likes = 0;
      let n = 0;
      for (const swipe of swipes) {
        n += swipe.weight;
        if (swipe.liked) likes += swipe.weight;
      }
      return { likes, n };
    })
    .filter((row) => row.n > 0);
  const total = rows.reduce((sum, row) => sum + row.n, 0);
  if (rows.length < PARAMS.empiricalMinCities || total < PARAMS.minSwipes) {
    return PARAMS.cityPriorStrength;
  }
  const mean = rows.reduce((sum, row) => sum + row.likes, 0) / total;
  const spread = rows.reduce((sum, row) => sum + row.n * (row.likes / row.n - mean) ** 2, 0);
  const squares = rows.reduce((sum, row) => sum + row.n * row.n, 0);
  const between = (spread - mean * (1 - mean) * (rows.length - 1)) / (total - squares / total);
  const [lo, hi] = PARAMS.priorStrengthRange;
  if (between <= 0) return hi;
  return clamp((mean * (1 - mean)) / between - 1, [lo, hi]);
}

// ─── State ────────────────────────────────────────────────────────────────────

/** Rebuilds the model state from a session's swipes. */
export function computeState(catalogue: Catalogue, session: SessionInput): ModelState {
  const { cities, relaxed } = eligibleCities(catalogue, session.constraints, session.vetoedCityIds);
  const weighted = weighSwipes(catalogue, session.swipes);
  const likeCount = weighted.filter((s) => s.liked).length;
  const base = (likeCount + 1) / (weighted.length + 2);
  const pseudo = quizPseudoLikes(session.quiz);

  const allCounts = new Map<string, Counts>();
  const byCity = new Map<number, WeightedSwipe[]>();
  for (const swipe of weighted) {
    addCounts(allCounts, swipe, 1);
    const list = byCity.get(swipe.place.cityId) ?? [];
    list.push(swipe);
    byCity.set(swipe.place.cityId, list);
  }

  const priorStrength = PARAMS.empiricalPrior
    ? empiricalPriorStrength([...byCity.values()])
    : PARAMS.cityPriorStrength;
  const estimates: CityEstimate[] = cities.map((city) => {
    const own = byCity.get(city.id) ?? [];
    // Tastes learnt on the other cities only: a city's own swipes count once, below.
    const counts = new Map([...allCounts].map(([f, c]) => [f, { ...c }]));
    if (PARAMS.leaveOneOut) for (const swipe of own) addCounts(counts, swipe, -1);
    const prefs = preferencesFrom(counts, pseudo, base);
    const priorMean = sigmoid(
      logit(base) +
        PARAMS.tasteGain * tasteMatch(catalogue.cityTastes.get(city.id), prefs) +
        climateShift(city, session.constraints, session.quiz),
    );
    let likes = 0;
    let skips = 0;
    for (const swipe of own) {
      if (swipe.liked) likes += swipe.weight;
      else skips += swipe.weight;
    }
    const k = priorStrength;
    const alpha = priorMean * k + likes;
    const beta = (1 - priorMean) * k + skips;
    const mean = alpha / (alpha + beta);
    const sd = Math.sqrt((mean * (1 - mean)) / (alpha + beta + 1));
    return {
      cityId: city.id,
      priorMean,
      alpha,
      beta,
      mean,
      pBest: 0,
      score: mean - PARAMS.prudence * sd,
      likes,
      skips,
    };
  });

  // Probability of being the best: share of joint draws where the city comes first.
  if (estimates.length > 0) {
    const random = createRandom(`${session.seed}:pbest:${session.swipes.length}`);
    const wins = new Array<number>(estimates.length).fill(0);
    for (let draw = 0; draw < PARAMS.monteCarloDraws; draw++) {
      let best = 0;
      let bestValue = -1;
      estimates.forEach((estimate, i) => {
        const value = betaApprox(estimate, random);
        if (value > bestValue) {
          bestValue = value;
          best = i;
        }
      });
      wins[best]++;
    }
    estimates.forEach((estimate, i) => {
      estimate.pBest = wins[i] / PARAMS.monteCarloDraws;
    });
  }
  estimates.sort((a, b) => b.score - a.score || b.mean - a.mean);

  // Confidence: probability that no other city beats the first by more than `indifference`.
  let confidence = estimates.length === 1 ? 1 : 0;
  if (estimates.length > 1) {
    const random = createRandom(`${session.seed}:confidence:${session.swipes.length}`);
    let sure = 0;
    for (let draw = 0; draw < PARAMS.monteCarloDraws; draw++) {
      const first = betaApprox(estimates[0], random);
      let others = -Infinity;
      for (let i = 1; i < estimates.length; i++) {
        others = Math.max(others, betaApprox(estimates[i], random));
      }
      if (first + PARAMS.indifference >= others) sure++;
    }
    confidence = sure / PARAMS.monteCarloDraws;
  }
  const swipeCount = session.swipes.length;
  const preferences = preferencesFrom(allCounts, pseudo, base);
  const vetoed = new Set(session.vetoedCityIds);
  const likesInPlay = [...likesByCity(catalogue, session)]
    .filter(([cityId]) => !vetoed.has(cityId))
    .reduce((sum, [, likes]) => sum + likes, 0);
  const stop =
    session.constraints.cityId != null
      ? tasteStop(catalogue, session, estimates, preferences, likeCount)
      : destinationStop(catalogue, session, estimates, likeCount, likesInPlay);
  return {
    eligibleCityIds: cities.map((city) => city.id),
    relaxed,
    estimates,
    preferences,
    swipeCount,
    likeCount,
    likesInPlay,
    confidence,
    ...stop,
  };
}

type Stop = Pick<ModelState, 'confirmedCityId' | 'closest' | 'progress' | 'ready'>;

/** Likes still needed in a city to hold `share` of the likes and `min` of them. */
export function missingLikes(cityLikes: number, totalLikes: number, share: number, min: number) {
  const forShare = Math.ceil((share * totalLikes - cityLikes) / (1 - share) - 1e-9);
  return Math.max(0, min - cityLikes, forShare);
}

/** Whether a city holds `share` of the likes and `min` of them. */
function holds(cityLikes: number, totalLikes: number, share: number, min: number): boolean {
  return missingLikes(cityLikes, totalLikes, share, min) === 0;
}

/**
 * Destination to find: stops once the best ranked city holds enough of the likes. Any of the 3
 * best was simulated too: it confirmed a city ranked lower more often wrongly.
 */
function destinationStop(
  catalogue: Catalogue,
  session: SessionInput,
  estimates: CityEstimate[],
  likeCount: number,
  likesInPlay: number,
): Stop {
  const best = estimates[0];
  const closest = best
    ? {
        cityId: best.cityId,
        missingLikes: missingLikes(
          likesByCity(catalogue, session).get(best.cityId) ?? 0,
          likesInPlay,
          PARAMS.minLikeShare,
          PARAMS.minCityLikes,
        ),
      }
    : null;
  const confirmedCityId = closest?.missingLikes === 0 ? closest.cityId : null;
  const swipeCount = session.swipes.length;
  const ready =
    estimates.length > 0 &&
    likeCount > 0 &&
    ((swipeCount >= PARAMS.minSwipes && confirmedCityId !== null) ||
      swipeCount >= PARAMS.maxSwipes);
  // 1 once the closest city holds enough likes, lower the more it still needs.
  const toward =
    closest && likeCount > 0
      ? PARAMS.minCityLikes / (closest.missingLikes + PARAMS.minCityLikes)
      : 0;
  const progress = ready
    ? 1
    : Math.min(
        0.95,
        Math.max(
          swipeCount / PARAMS.maxSwipes,
          Math.min(swipeCount / PARAMS.minSwipes, 1) * toward,
        ),
      );
  return { confirmedCityId, closest, progress, ready };
}

/** City picked: stops once the tastes are known. */
function tasteStop(
  catalogue: Catalogue,
  session: SessionInput,
  estimates: CityEstimate[],
  preferences: Map<string, number>,
  likeCount: number,
): Stop {
  const cityId = estimates[0]?.cityId;
  if (cityId === undefined)
    return { confirmedCityId: null, closest: null, progress: 0, ready: false };
  const swipeCount = session.swipes.length;
  const city = catalogue.cityById.get(cityId)!;

  // A restaurant and an activity liked, when the city has some.
  const needed = (['restaurant', 'activity'] as const).filter((category) =>
    city.places.some((place) => place.category === category),
  );
  const likedCategories = new Set(
    session.swipes
      .filter((swipe) => swipe.liked)
      .map((swipe) => catalogue.placeById.get(swipe.placeId)?.category),
  );
  const categoriesMet = needed.filter((category) => likedCategories.has(category)).length;

  // Swipes over which the 3 main tastes have not changed.
  const signature = (swipes: Observation[], prefs: Map<string, number>) =>
    topTastes(catalogue, swipes, prefs)
      .map((taste) => taste.feature)
      .join('|');
  const current = signature(session.swipes, preferences);
  let stableFor = 0;
  if (current !== '') {
    while (
      stableFor < PARAMS.tasteStableOver &&
      stableFor < swipeCount &&
      signature(
        session.swipes.slice(0, swipeCount - stableFor - 1),
        sessionPreferences(
          catalogue,
          session.swipes.slice(0, swipeCount - stableFor - 1),
          session.quiz,
        ),
      ) === current
    ) {
      stableFor++;
    }
  }

  // A small city runs out of places first.
  const minSwipes = Math.min(PARAMS.tasteMinSwipes, city.places.length);
  const maxSwipes = Math.min(PARAMS.tasteMaxSwipes, city.places.length);
  const known =
    swipeCount >= minSwipes &&
    likeCount >= PARAMS.tasteMinLikes &&
    categoriesMet === needed.length &&
    stableFor >= PARAMS.tasteStableOver;
  const ready = likeCount > 0 && (known || swipeCount >= maxSwipes);
  const parts = [
    Math.min(1, swipeCount / minSwipes),
    Math.min(1, likeCount / PARAMS.tasteMinLikes),
    needed.length === 0 ? 1 : categoriesMet / needed.length,
    stableFor / PARAMS.tasteStableOver,
  ];
  const progress = ready
    ? 1
    : Math.min(
        0.95,
        Math.max(swipeCount / maxSwipes, parts.reduce((a, b) => a + b) / parts.length),
      );
  return {
    confirmedCityId: known || ready ? cityId : null,
    closest: { cityId, missingLikes: Math.max(0, PARAMS.tasteMinLikes - likeCount) },
    progress,
    ready,
  };
}

/** Feature preferences learnt from swipes (and the quiz), as `computeState` learns them. */
export function sessionPreferences(
  catalogue: Catalogue,
  swipes: Observation[],
  quiz: Quiz | null,
): Map<string, number> {
  const weighted = weighSwipes(catalogue, swipes);
  const likes = weighted.filter((s) => s.liked).length;
  const counts = new Map<string, Counts>();
  for (const swipe of weighted) addCounts(counts, swipe, 1);
  return preferencesFrom(counts, quizPseudoLikes(quiz), (likes + 1) / (weighted.length + 2));
}

/** Progress towards the stop, from 0 to 1, for the progress bar. */
export function progressValue(state: ModelState): number {
  return state.progress;
}

// ─── Next card ────────────────────────────────────────────────────────────────

/** Draws the city to show next: Thompson sampling, top-two. */
function drawCity(state: ModelState, random: () => number): { cityId: number; reason: CardReason } {
  const sample = () => {
    let best = state.estimates[0];
    let bestValue = -1;
    for (const estimate of state.estimates) {
      const value = betaApprox(estimate, random);
      if (value > bestValue) {
        bestValue = value;
        best = estimate;
      }
    }
    return best.cityId;
  };
  const leader = sample();
  let cityId = leader;
  if (random() < PARAMS.rivalShare) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const other = sample();
      if (other !== leader) {
        cityId = other;
        break;
      }
    }
  }
  const rank = state.estimates.findIndex((estimate) => estimate.cityId === cityId);
  const reason: CardReason = rank === 0 ? 'best' : rank === 1 ? 'rival' : 'explore';
  return { cityId, reason };
}

/** The tag of a traveler in a wheelchair: a place known not to be accessible is ruled out too. */
export const WHEELCHAIR = 'fauteuil-roulant';

/** True when nothing in the travelers' answers rules the place out. */
export function placeAllowed(place: ModelPlace, exclusions: Exclusions | undefined): boolean {
  if (!exclusions) return true;
  if (place.notSuitableFor?.some((tag) => exclusions.avoid.includes(tag))) return false;
  if (exclusions.avoid.includes(WHEELCHAIR) && place.wheelchairAccessible === false) return false;
  const { youngestAge } = exclusions;
  return youngestAge === null || place.minAge == null || place.minAge <= youngestAge;
}

/** Ids of the places the travelers' answers rule out. */
function ruledOut(catalogue: Catalogue, exclusions: Exclusions | undefined): Set<string> {
  const ids = new Set<string>();
  if (!exclusions) return ids;
  for (const place of catalogue.placeById.values()) {
    if (!placeAllowed(place, exclusions)) ids.add(place.id);
  }
  return ids;
}

/** 0 to 1: how touristic a place is, from its number of reviews (10 000 or more: 1). */
function touristic(place: ModelPlace): number {
  return place.reviews ? Math.min(1, Math.log10(1 + place.reviews) / 4) : 0;
}

/**
 * The most telling place of a city: a category not seen there yet, typical features, rated. With
 * `activity`, an activity if the city has one left, the most touristic first; otherwise its most
 * telling place of any category.
 */
function pickPlace(
  catalogue: Catalogue,
  city: ModelCity,
  excluded: Set<string>,
  seenCategories: Map<ModelCategory, number>,
  random: () => number,
  activity = false,
): ModelPlace | null {
  const tastes = catalogue.cityTastes.get(city.id);
  const onlyActivities =
    activity &&
    city.places.some((place) => place.category === 'activity' && !excluded.has(place.id));
  let best: ModelPlace | null = null;
  let bestScore = -Infinity;
  for (const place of city.places) {
    if (excluded.has(place.id)) continue;
    if (onlyActivities && place.category !== 'activity') continue;
    let typical = 0;
    for (const feature of place.features) typical += tastes?.get(feature) ?? 0;
    typical /= Math.sqrt(place.features.length + 1);
    const score =
      (onlyActivities ? 0 : -1.5 * (seenCategories.get(place.category) ?? 0)) +
      typical +
      0.3 * ((place.rating ?? 3.5) / 5) +
      (activity ? 0.6 * touristic(place) : 0) +
      0.2 * random();
    if (score > bestScore) {
      bestScore = score;
      best = place;
    }
  }
  return best;
}

export interface NextCard {
  placeId: string;
  cityId: number;
  reason: CardReason;
}

/**
 * The next `count` cards, never one of `excludeIds` (swiped or already waiting in the deck).
 * Each card is chosen as if the previous ones had not been answered yet.
 */
export function nextCards(
  catalogue: Catalogue,
  session: SessionInput,
  state: ModelState,
  excludeIds: string[],
  count: number,
): NextCard[] {
  const random = createRandom(`${session.seed}:next:${session.swipes.length}:${excludeIds.length}`);
  const excluded = new Set([...excludeIds, ...session.swipes.map((s) => s.placeId)]);
  // Kept apart from `excluded`: they were never shown, so they count in no share below.
  const forbidden = ruledOut(catalogue, session.exclusions);
  const eligible = new Set(state.eligibleCityIds);

  // Categories already shown per city, waiting cards included.
  const seen = new Map<number, Map<ModelCategory, number>>();
  for (const id of excluded) {
    const place = catalogue.placeById.get(id);
    if (!place) continue;
    const perCity = seen.get(place.cityId) ?? new Map<ModelCategory, number>();
    perCity.set(place.category, (perCity.get(place.category) ?? 0) + 1);
    seen.set(place.cityId, perCity);
  }

  // Destination to find: activities first, then about one card in two (waiting cards included).
  const findsCity = session.constraints.cityId == null;
  let shown = 0;
  let activities = 0;
  for (const id of excluded) {
    shown++;
    if (catalogue.placeById.get(id)?.category === 'activity') activities++;
  }
  const wantsActivity = () =>
    findsCity && (shown < PARAMS.openingActivities || activities < PARAMS.activityShare * shown);

  const cards: NextCard[] = [];
  let estimates = state.estimates;
  for (let attempt = 0; cards.length < count && attempt < count * 10; attempt++) {
    if (estimates.length === 0) break;
    const { cityId, reason } = drawCity({ ...state, estimates }, random);
    const city = catalogue.cityById.get(cityId);
    const place =
      city && eligible.has(cityId)
        ? pickPlace(
            catalogue,
            city,
            forbidden.size > 0 ? new Set([...excluded, ...forbidden]) : excluded,
            seen.get(cityId) ?? new Map(),
            random,
            wantsActivity(),
          )
        : null;
    if (!place) {
      // Every place of this city was shown: draw among the others.
      estimates = estimates.filter((estimate) => estimate.cityId !== cityId);
      continue;
    }
    excluded.add(place.id);
    shown++;
    if (place.category === 'activity') activities++;
    const perCity = seen.get(cityId) ?? new Map<ModelCategory, number>();
    perCity.set(place.category, (perCity.get(place.category) ?? 0) + 1);
    seen.set(cityId, perCity);
    cards.push({ placeId: place.id, cityId, reason });
  }
  return cards;
}

// ─── Result ───────────────────────────────────────────────────────────────────

export interface TasteReason {
  feature: string;
  /** Places liked during the session that have this feature. */
  likedCount: number;
  /** Share of the city's places that have it (1 for its setting: coast, nature…). */
  share: number;
}

export interface Proposal {
  cityId: number;
  pBest: number;
  mean: number;
  /** Features the user liked that this city has a lot of, most telling first. */
  tastes: TasteReason[];
  /** Average high of the travel month, when the month is known. */
  tempHighC: number | null;
  likedPlaceIds: string[];
  /** Places of the city not swiped yet that match the tastes, best first. */
  suggestedPlaceIds: string[];
}

/** Share of a city's places that have a feature (1 for its setting: coast, nature…). */
export function featureShare(catalogue: Catalogue, cityId: number, feature: string): number {
  const weight = catalogue.cityTastes.get(cityId)?.get(feature) ?? 0;
  const rarity = catalogue.rarity.get(feature) ?? 0;
  return rarity > 0 ? weight / rarity : 0;
}

/** Likes in each city. */
function likesByCity(catalogue: Catalogue, session: SessionInput): Map<number, number> {
  const counts = new Map<number, number>();
  for (const swipe of session.swipes) {
    const cityId = swipe.liked ? catalogue.placeById.get(swipe.placeId)?.cityId : undefined;
    if (cityId !== undefined) counts.set(cityId, (counts.get(cityId) ?? 0) + 1);
  }
  return counts;
}

/** Places liked with each feature. */
function likedCounts(catalogue: Catalogue, swipes: Observation[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const swipe of swipes) {
    if (!swipe.liked) continue;
    for (const feature of new Set(catalogue.placeById.get(swipe.placeId)?.features ?? [])) {
      counts.set(feature, (counts.get(feature) ?? 0) + 1);
    }
  }
  return counts;
}

/**
 * What the user likes most over the whole session: features liked at least twice and more than
 * average, the most liked and most telling first.
 */
export function topTastes(
  catalogue: Catalogue,
  swipes: Observation[],
  preferences: Map<string, number>,
  count = 3,
): { feature: string; likedCount: number }[] {
  return [...likedCounts(catalogue, swipes)]
    .map(([feature, likedCount]) => ({
      feature,
      likedCount,
      score: likedCount * (preferences.get(feature) ?? 0),
    }))
    .filter((taste) => taste.likedCount >= 2 && taste.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map(({ feature, likedCount }) => ({ feature, likedCount }));
}

/** At most this many places of one category among the suggestions. */
const SUGGESTIONS_PER_CATEGORY = 2;

/** Places of a city not swiped yet, best match with the tastes first, varied categories. */
function suggestedPlaces(
  city: ModelCity,
  preferences: Map<string, number>,
  swiped: Set<string>,
  count: number,
  exclusions: Exclusions | undefined,
): string[] {
  const perCategory = new Map<ModelCategory, number>();
  return city.places
    .filter((place) => !swiped.has(place.id) && placeAllowed(place, exclusions))
    .map((place) => {
      let taste = 0;
      for (const feature of place.features) taste += preferences.get(feature) ?? 0;
      taste /= Math.sqrt(place.features.length + 1);
      return { place, taste, score: taste + 0.3 * ((place.rating ?? 3.5) / 5) };
    })
    .filter(({ taste }) => taste > 0)
    .sort((a, b) => b.score - a.score)
    .filter(({ place }) => {
      const seen = perCategory.get(place.category) ?? 0;
      perCategory.set(place.category, seen + 1);
      return seen < SUGGESTIONS_PER_CATEGORY;
    })
    .slice(0, count)
    .map(({ place }) => place.id);
}

/**
 * The cities to propose, whatever their country, each with what explains it. Once a city is
 * confirmed: that city, then the best ranked with enough likes to be alternatives. Before: the
 * best ranked cities the user liked something in, for the user to choose among.
 */
export function proposedCityIds(
  catalogue: Catalogue,
  session: SessionInput,
  state: ModelState,
  count = 3,
): number[] {
  if (state.estimates.length <= 1) return state.estimates.map((estimate) => estimate.cityId);
  const likesIn = likesByCity(catalogue, session);
  const likes = (cityId: number) => likesIn.get(cityId) ?? 0;
  if (state.confirmedCityId !== null) {
    const alternatives = state.estimates
      .map((estimate) => estimate.cityId)
      .filter(
        (cityId) =>
          cityId !== state.confirmedCityId &&
          holds(likes(cityId), state.likesInPlay, PARAMS.altLikeShare, PARAMS.altCityLikes),
      );
    return [state.confirmedCityId, ...alternatives].slice(0, count);
  }
  const liked = state.estimates.filter((estimate) => likes(estimate.cityId) > 0);
  return (liked.length > 0 ? liked : state.estimates)
    .slice(0, count)
    .map((estimate) => estimate.cityId);
}

/** The cities proposed (see `proposedCityIds`), each with what explains it. */
export function proposals(
  catalogue: Catalogue,
  session: SessionInput,
  state: ModelState,
  count = 3,
): Proposal[] {
  const liked = session.swipes.filter((s) => s.liked);
  const likedWith = likedCounts(catalogue, session.swipes);
  const swiped = new Set(session.swipes.map((s) => s.placeId));
  const estimateOf = new Map(state.estimates.map((estimate) => [estimate.cityId, estimate]));
  return proposedCityIds(catalogue, session, state, count).map((cityId) => {
    const estimate = estimateOf.get(cityId)!;
    const city = catalogue.cityById.get(cityId)!;
    const tastes = catalogue.cityTastes.get(city.id) ?? new Map<string, number>();
    const reasons = [...tastes]
      .map(([feature, weight]) => ({
        feature,
        score: weight * (state.preferences.get(feature) ?? 0),
        likedCount: likedWith.get(feature) ?? 0,
        share: featureShare(catalogue, city.id, feature),
      }))
      .filter((reason) => reason.score > 0 && reason.likedCount > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ feature, likedCount, share }) => ({ feature, likedCount, share }));
    const month = session.constraints.month;
    return {
      cityId: city.id,
      pBest: estimate.pBest,
      mean: estimate.mean,
      tastes: reasons,
      tempHighC:
        month !== null && city.profile ? (city.profile.tempHighC[month - 1] ?? null) : null,
      likedPlaceIds: liked
        .filter((s) => catalogue.placeById.get(s.placeId)?.cityId === city.id)
        .map((s) => s.placeId),
      // More than shown: the caller keeps those it has a card for.
      suggestedPlaceIds: suggestedPlaces(city, state.preferences, swiped, 12, session.exclusions),
    };
  });
}
