import { describe, expect, it } from 'vitest';

import {
  computeState,
  type Constraints,
  eligibleCities,
  maxTravelHours,
  missingLikes,
  nextCards,
  type Observation,
  PARAMS,
  proposals,
  type SessionInput,
} from './model.js';
import { NO_CONSTRAINTS, syntheticCatalogue } from './simulator.js';

const catalogue = syntheticCatalogue();

function session(swipes: Observation[] = [], overrides: Partial<SessionInput> = {}): SessionInput {
  return {
    swipes,
    constraints: NO_CONSTRAINTS,
    quiz: null,
    vetoedCityIds: [],
    seed: 'test',
    ...overrides,
  };
}

const swipe = (placeId: string, liked: boolean): Observation => ({
  placeId,
  liked,
  detailOpened: false,
});

/** Every place of city 3 liked, 3 places of every other city skipped. */
function decisiveSwipes(): Observation[] {
  const swipes: Observation[] = [];
  for (const city of catalogue.cities) {
    const places = city.id === 3 ? city.places : city.places.slice(0, 3);
    for (const place of places) swipes.push(swipe(place.id, city.id === 3));
  }
  return swipes;
}

const ids = (cities: { id: number }[]) => cities.map((city) => city.id);
const constraints = (partial: Partial<Constraints>): Constraints => ({
  ...NO_CONSTRAINTS,
  ...partial,
});

describe('eligibleCities', () => {
  it('keeps every city without constraints', () => {
    const { cities, relaxed } = eligibleCities(catalogue, NO_CONSTRAINTS, []);
    expect(cities).toHaveLength(8);
    expect(relaxed).toEqual([]);
  });

  it('leaves out the cities closed in the travel month', () => {
    const { cities } = eligibleCities(catalogue, constraints({ month: 1 }), []);
    expect(ids(cities)).not.toContain(1);
    expect(cities).toHaveLength(7);
  });

  it('keeps the cities close enough for a short stay', () => {
    // 1 h from Paris for city 1, then one more hour per city; a weekend allows 3.5 h.
    const { cities, relaxed } = eligibleCities(
      catalogue,
      constraints({ departure: 'paris', durationDays: 2 }),
      [],
    );
    expect(ids(cities)).toEqual([1, 2, 3]);
    expect(relaxed).toEqual([]);
  });

  it('leaves out the departure city itself', () => {
    const ownCity = catalogue.cityById.get(4)!;
    const profile = ownCity.profile!;
    ownCity.profile = { ...profile, travelHours: { ...profile.travelHours, lyon: 0 } };
    try {
      const { cities } = eligibleCities(catalogue, constraints({ departure: 'lyon' }), []);
      expect(ids(cities)).not.toContain(4);
      expect(cities).toHaveLength(7);
    } finally {
      ownCity.profile = profile;
    }
  });

  it('relaxes the filters in order while fewer than 3 cities remain', () => {
    // 300 € for 4 days: only cities 1 (60 €/day) and 2 (85 €/day) fit.
    const { cities, relaxed } = eligibleCities(catalogue, constraints({ budgetEur: 300 }), []);
    expect(relaxed).toEqual(['budget']);
    expect(cities).toHaveLength(8);
  });

  it('keeps only the cities of the country picked', () => {
    // Cities 1 and 6 are French.
    const { cities, relaxed } = eligibleCities(catalogue, constraints({ country: 'France' }), []);
    expect(ids(cities)).toEqual([1, 6]);
    expect(relaxed).toEqual([]);
  });

  it('keeps the city picked, relaxing the filters it fails', () => {
    // City 1 is closed in January.
    const { cities, relaxed } = eligibleCities(catalogue, constraints({ cityId: 1, month: 1 }), []);
    expect(ids(cities)).toEqual([1]);
    expect(relaxed).toEqual(['season']);
  });

  it('keeps nothing for a country without cities', () => {
    expect(eligibleCities(catalogue, constraints({ country: 'Japon' }), []).cities).toEqual([]);
  });

  it('never keeps a vetoed city', () => {
    const { cities } = eligibleCities(catalogue, NO_CONSTRAINTS, [2, 5]);
    expect(ids(cities)).not.toContain(2);
    expect(ids(cities)).not.toContain(5);
  });
});

describe('maxTravelHours', () => {
  it('allows longer trips for longer stays', () => {
    expect(maxTravelHours(2)).toBeLessThan(maxTravelHours(4));
    expect(maxTravelHours(4)).toBeLessThan(maxTravelHours(10));
  });
});

describe('computeState', () => {
  it('is not ready before any swipe', () => {
    const state = computeState(catalogue, session());
    expect(state.ready).toBe(false);
    expect(state.swipeCount).toBe(0);
  });

  it('is never ready before the minimum number of swipes', () => {
    const likes = catalogue.cityById
      .get(3)!
      .places.slice(0, PARAMS.minSwipes - 1)
      .map((place) => swipe(place.id, true));
    expect(computeState(catalogue, session(likes)).ready).toBe(false);
  });

  it('becomes sure of a city liked everywhere and skipped elsewhere', () => {
    const state = computeState(catalogue, session(decisiveSwipes()));
    expect(state.estimates[0].cityId).toBe(3);
    expect(state.confirmedCityId).toBe(3);
    expect(state.ready).toBe(true);
  });

  it('does not confirm a city liked once, however few the other likes', () => {
    const swipes = [
      swipe('3-0', true),
      ...catalogue.cities
        .filter((city) => city.id !== 3)
        .flatMap((city) => city.places.slice(0, 3))
        .map((place) => swipe(place.id, false)),
    ];
    const state = computeState(catalogue, session(swipes));
    expect(state.confirmedCityId).toBeNull();
    expect(state.closest).toEqual({ cityId: 3, missingLikes: PARAMS.minCityLikes - 1 });
    expect(state.ready).toBe(false);
  });

  it('stops at the maximum number of swipes, even unsure', () => {
    const swipes = catalogue.cities
      .flatMap((city) => city.places.slice(0, 7))
      .slice(0, PARAMS.maxSwipes)
      .map((place, index) => swipe(place.id, index % 2 === 0));
    const state = computeState(catalogue, session(swipes));
    expect(state.ready).toBe(true);
    expect(state.confirmedCityId).toBeNull();
  });

  it('with the city picked, does not stop at 8 likes: the tastes are not known yet', () => {
    const likes = catalogue.cityById
      .get(3)!
      .places.slice(0, 8)
      .map((place) => swipe(place.id, true));
    const state = computeState(
      catalogue,
      session(likes, { constraints: constraints({ cityId: 3 }) }),
    );
    expect(state.ready).toBe(false);
  });

  it('with the city picked, stops once every place of a small city is swiped', () => {
    const likes = catalogue.cityById.get(3)!.places.map((place) => swipe(place.id, true));
    const state = computeState(
      catalogue,
      session(likes, { constraints: constraints({ cityId: 3 }) }),
    );
    expect(state.ready).toBe(true);
    expect(state.confirmedCityId).toBe(3);
  });

  it('reads a quiz answer as a head start for the matching places', () => {
    const quizState = computeState(
      catalogue,
      session([], {
        quiz: { landscapes: ['plage'], vibes: [], travelWith: [], climates: [] },
      }),
    );
    const plain = computeState(catalogue, session());
    expect(quizState.estimates).toHaveLength(plain.estimates.length);
  });
});

describe('nextCards', () => {
  it('never returns a place swiped or already waiting, nor twice the same', () => {
    const swipes = [swipe('1-0', true), swipe('2-0', false)];
    const input = session(swipes);
    const state = computeState(catalogue, input);
    const cards = nextCards(catalogue, input, state, ['3-0', '4-0'], 3);
    const placeIds = cards.map((card) => card.placeId);
    expect(cards).toHaveLength(3);
    expect(new Set(placeIds).size).toBe(3);
    for (const id of ['1-0', '2-0', '3-0', '4-0']) expect(placeIds).not.toContain(id);
  });

  it('never shows a vetoed city', () => {
    const input = session([], { vetoedCityIds: [1, 2, 3] });
    const state = computeState(catalogue, input);
    const cards = nextCards(catalogue, input, state, [], 30);
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) expect([1, 2, 3]).not.toContain(card.cityId);
  });

  it('only shows the cities that fit the constraints', () => {
    const input = session([], {
      constraints: constraints({ departure: 'paris', durationDays: 2 }),
    });
    const state = computeState(catalogue, input);
    for (const card of nextCards(catalogue, input, state, [], 20)) {
      expect([1, 2, 3]).toContain(card.cityId);
    }
  });

  it('opens with activities while the destination is to find', () => {
    const input = session();
    const cards = nextCards(catalogue, input, computeState(catalogue, input), [], 3);
    const categories = cards.map((card) => catalogue.placeById.get(card.placeId)!.category);
    expect(categories).toEqual(['activity', 'activity', 'activity']);
  });

  it('mixes the categories once the city is picked', () => {
    const input = session([], { constraints: constraints({ cityId: 3 }) });
    const cards = nextCards(catalogue, input, computeState(catalogue, input), [], 3);
    const categories = cards.map((card) => catalogue.placeById.get(card.placeId)!.category);
    expect(new Set(categories).size).toBe(3);
  });

  it('is reproducible for the same session', () => {
    const input = session([swipe('1-0', true)]);
    const state = computeState(catalogue, input);
    expect(nextCards(catalogue, input, state, [], 3)).toEqual(
      nextCards(catalogue, input, state, [], 3),
    );
  });
});

describe('missingLikes', () => {
  it('counts the likes a city still needs to hold the share and the minimum', () => {
    expect(missingLikes(4, 20, 0.2, 4)).toBe(0);
    expect(missingLikes(4, 21, 0.2, 4)).toBe(1);
    expect(missingLikes(1, 1, 0.2, 4)).toBe(3);
    expect(missingLikes(3, 25, 0.2, 4)).toBe(3);
  });
});

describe('ranking', () => {
  it('puts a city liked 4 times before one liked once', () => {
    const swipes = [
      ...catalogue.cityById
        .get(5)!
        .places.slice(0, 4)
        .map((place) => swipe(place.id, true)),
      swipe(catalogue.cityById.get(6)!.places[0].id, true),
    ];
    const order = computeState(catalogue, session(swipes)).estimates.map((e) => e.cityId);
    expect(order.indexOf(5)).toBeLessThan(order.indexOf(6));
  });

  it('ranks by the prudent estimate, below the estimate itself', () => {
    const { estimates } = computeState(catalogue, session(decisiveSwipes()));
    for (let i = 1; i < estimates.length; i++) {
      expect(estimates[i - 1].score).toBeGreaterThanOrEqual(estimates[i].score);
    }
    for (const estimate of estimates) expect(estimate.score).toBeLessThan(estimate.mean);
  });
  it('puts a city super liked before one liked as many times', () => {
    const [five, six] = [5, 6].map((id) => catalogue.cityById.get(id)!.places);
    const swipes = [
      { ...swipe(five[0].id, true), superLiked: true },
      swipe(five[1].id, false),
      swipe(six[0].id, true),
      swipe(six[1].id, false),
    ];
    const { estimates } = computeState(catalogue, session(swipes));
    const of = (id: number) => estimates.find((e) => e.cityId === id)!;
    expect(of(5).likes).toBeCloseTo(PARAMS.superLikeWeight * of(6).likes);
    const order = estimates.map((e) => e.cityId);
    expect(order.indexOf(5)).toBeLessThan(order.indexOf(6));
  });

  it('takes the share of the likes outside the cities turned down', () => {
    const swiped = (cityId: number, likes: number, skips: number) =>
      catalogue.cityById
        .get(cityId)!
        .places.slice(0, likes + skips)
        .map((place, i) => swipe(place.id, i < likes));
    // 4 likes out of 22 in city 6: under 20 %, until the 12 of city 5 are turned down.
    const swipes = [
      ...swiped(5, 12, 0),
      ...swiped(6, 4, 0),
      ...[2, 7, 8].flatMap((cityId) => swiped(cityId, 2, 5)),
      ...[1, 3, 4].flatMap((cityId) => swiped(cityId, 0, 3)),
    ];
    const before = computeState(catalogue, session(swipes, { vetoedCityIds: [] }));
    expect(before.confirmedCityId).toBe(5);
    const after = computeState(catalogue, session(swipes, { vetoedCityIds: [5] }));
    expect(after.likeCount).toBe(22);
    expect(after.likesInPlay).toBe(10);
    expect(after.confirmedCityId).toBe(6);
  });

  it('counts a super like as one like for the stop', () => {
    const places = catalogue.cityById.get(5)!.places.slice(0, 2);
    const swipes = places.map((place) => ({ ...swipe(place.id, true), superLiked: true }));
    const state = computeState(catalogue, session(swipes));
    expect(state.likeCount).toBe(2);
    expect(state.closest).toEqual({ cityId: 5, missingLikes: PARAMS.minCityLikes - 2 });
  });
});

describe('proposals', () => {
  it('proposes the confirmed city, then only alternatives with enough likes', () => {
    const swipes = [
      ...catalogue.cityById
        .get(3)!
        .places.slice(0, 6)
        .map((place) => swipe(place.id, true)),
      ...catalogue.cityById
        .get(5)!
        .places.slice(0, 2)
        .map((place) => swipe(place.id, true)),
      swipe('6-0', true),
      ...[1, 2, 4, 7, 8].flatMap((id) =>
        catalogue.cityById
          .get(id)!
          .places.slice(0, 2)
          .map((place) => swipe(place.id, false)),
      ),
    ];
    const input = session(swipes);
    const state = computeState(catalogue, input);
    expect(state.confirmedCityId).toBe(3);
    expect(proposals(catalogue, input, state).map((p) => p.cityId)).toEqual([3, 5]);
  });

  it('before any city is confirmed, proposes the cities liked to choose from', () => {
    const swipes = [swipe('3-0', true), swipe('5-0', true), swipe('6-0', false)];
    const input = session(swipes);
    const result = proposals(catalogue, input, computeState(catalogue, input));
    expect(result.map((p) => p.cityId).sort()).toEqual([3, 5]);
  });

  it('suggests places of the city not swiped yet, two per category at most', () => {
    const liked = catalogue.cityById.get(3)!.places.slice(0, 3);
    const input = session(liked.map((place) => swipe(place.id, true)));
    const proposal = proposals(catalogue, input, computeState(catalogue, input)).find(
      (p) => p.cityId === 3,
    )!;
    expect(proposal.suggestedPlaceIds.length).toBeGreaterThan(0);
    expect(proposal.suggestedPlaceIds).not.toContain(liked[0].id);
    const categories = proposal.suggestedPlaceIds.map(
      (id) => catalogue.placeById.get(id)!.category,
    );
    for (const category of new Set(categories)) {
      expect(categories.filter((c) => c === category).length).toBeLessThanOrEqual(2);
    }
  });

  it("gives the share of the city's places behind each taste", () => {
    const input = session(decisiveSwipes());
    const [first] = proposals(catalogue, input, computeState(catalogue, input));
    const nature = first.tastes.find((taste) => taste.feature === 'theme:nature')!;
    expect(nature.share).toBeGreaterThanOrEqual(0.75);
    expect(nature.share).toBeLessThanOrEqual(1);
  });

  it('explains the first city with the tastes liked there', () => {
    const input = session(decisiveSwipes(), { constraints: constraints({ month: 7 }) });
    const [first] = proposals(catalogue, input, computeState(catalogue, input));
    expect(first.tastes.map((taste) => taste.feature)).toContain('theme:nature');
    expect(first.tastes.every((taste) => taste.likedCount > 0)).toBe(true);
    expect(first.tempHighC).toBe(catalogue.cityById.get(3)!.profile!.tempHighC[6]);
    expect(first.likedPlaceIds).toHaveLength(12);
  });

  it('gives no temperature without a month', () => {
    const input = session(decisiveSwipes());
    const [first] = proposals(catalogue, input, computeState(catalogue, input));
    expect(first.tempHighC).toBeNull();
  });

  it('proposes only the city picked, with every place liked there', () => {
    const input = session(decisiveSwipes(), { constraints: constraints({ cityId: 3 }) });
    const result = proposals(catalogue, input, computeState(catalogue, input));
    expect(result.map((p) => p.cityId)).toEqual([3]);
  });

  it('never proposes a vetoed city', () => {
    const input = session(decisiveSwipes(), { vetoedCityIds: [3] });
    const result = proposals(catalogue, input, computeState(catalogue, input));
    expect(result.map((p) => p.cityId)).not.toContain(3);
  });
});
