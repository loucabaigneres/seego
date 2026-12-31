import { describe, expect, it } from 'vitest';

import { budgetLevel, filterByBudget } from './budget.js';
import { filterByDiet } from './diet.js';
import { planItinerary, type PlannerInput } from './planner.js';
import type { ItinItem } from './types.js';

const PARIS = { lat: 48.8566, lng: 2.3522 };

/** A place `km` north of the centre, with the level the router would give it. */
function place(
  title: string,
  category: string,
  options: Partial<ItinItem> & { km?: number; url?: string } = {},
): ItinItem {
  const { km = 1, url = null, ...fields } = options;
  const item: ItinItem = {
    activityId: title,
    discoveryContentId: title,
    title,
    locationName: title,
    description: null,
    coordinates: null,
    lat: PARIS.lat + km / 111,
    lng: PARIS.lng,
    mainMediaUrl: null,
    category,
    price: null,
    subcategory: null,
    liked: false,
    ...fields,
  };
  return { ...item, budgetLevel: budgetLevel({ ...item, url }) };
}

const restaurant = (title: string, options: Parameters<typeof place>[2] = {}) =>
  place(title, 'restaurant', options);
const titles = (items: ItinItem[]) => items.map((i) => i.title);

const MICHELIN = 'https://guide.michelin.com/fr/fr/ile-de-france/paris/restaurant/x';

describe('budgetLevel', () => {
  it('estimates the restaurants without a price that are known to be expensive', () => {
    expect(restaurant('Sormani', { url: MICHELIN }).budgetLevel).toBe(3);
    expect(restaurant('La Scène Thélème', { subcategory: ['gastronomique'] }).budgetLevel).toBe(4);
    expect(restaurant('Café Mirabelle').budgetLevel).toBeNull();
  });

  it('trusts the price when there is one', () => {
    expect(restaurant('Bib', { url: MICHELIN, price: '€' }).budgetLevel).toBe(1);
    expect(
      restaurant('Bistronomie', { subcategory: ['gastronomique'], price: '€€' }).budgetLevel,
    ).toBe(2);
  });

  it('never takes a luxury hotel for a cheap one', () => {
    expect(place('Palace', 'hotel', { subcategory: ['luxe'], price: '€€' }).budgetLevel).toBe(3);
    expect(place('Palace', 'hotel', { subcategory: ['luxe'], price: '€€€€' }).budgetLevel).toBe(4);
  });
});

describe('filterByBudget', () => {
  const pool = [
    restaurant('cheap', { price: '€' }),
    restaurant('fair', { price: '€€' }),
    restaurant('dear', { price: '€€€' }),
    restaurant('palace', { price: '€€€€' }),
    restaurant('unknown'),
  ];
  const options = { center: PARIS, needed: 2, wanted: 2 };

  it('keeps what each budget allows', () => {
    expect(titles(filterByBudget(pool, 'budget', options))).toEqual(['cheap', 'fair']);
    expect(titles(filterByBudget(pool, 'mid', options))).toEqual([
      'cheap',
      'fair',
      'dear',
      'unknown',
    ]);
    expect(filterByBudget(pool, 'premium', options)).toEqual(pool);
    expect(filterByBudget(pool, null, options)).toEqual(pool);
  });

  it('tops a thin pool up with unknown prices, then the cheapest level above', () => {
    const thin = [pool[3]!, pool[2]!, pool[4]!];
    expect(titles(filterByBudget(thin, 'budget', { ...options, needed: 1 }))).toEqual(['unknown']);
    expect(titles(filterByBudget(thin, 'budget', options))).toEqual(['dear', 'unknown']);
  });

  it('rules out a liked place above the budget, but never an imported one', () => {
    const liked = restaurant('liked', { price: '€€€€', liked: true });
    const imported = restaurant('imported', { price: '€€€€', imported: true });
    expect(titles(filterByBudget([...pool, liked, imported], 'budget', options))).toEqual([
      'cheap',
      'fair',
      'imported',
    ]);
  });
});

describe('filterByDiet', () => {
  const grill = restaurant('Bulgogi');
  const steak = restaurant('Asador', { subcategory: ['viandes-grillades'] });
  const fish = restaurant('Le Port', { subcategory: ['fruits-de-mer'] });
  const pizza = restaurant('Pizzeria', { subcategory: ['pizza'] });
  const mezze = restaurant('Le Cèdre', { description: 'Entre mezze et grillades parfumées' });
  const veggie = restaurant('Bioveggy', { subcategory: ['vegetarienne'] });
  const halalGrill = restaurant('Cappadocia', {
    subcategory: ['viandes-grillades'],
    description: 'Une cuisine anatolienne halal',
  });
  const all = [grill, steak, fish, pizza, mezze, veggie, halalGrill];

  it.each([
    ['vegetarian', ['Pizzeria', 'Le Cèdre', 'Bioveggy']],
    ['Végétalien', ['Pizzeria', 'Le Cèdre', 'Bioveggy']],
    ['vegan, gluten_free', ['Le Cèdre', 'Bioveggy']],
    ['halal', ['Le Port', 'Pizzeria', 'Le Cèdre', 'Bioveggy', 'Cappadocia']],
    ['kosher', ['Pizzeria', 'Le Cèdre', 'Bioveggy']],
  ])('%s', (diet, expected) => {
    expect(titles(filterByDiet(all, diet))).toEqual(expected);
  });

  it('changes nothing without a diet it knows', () => {
    expect(filterByDiet(all, null)).toBe(all);
    expect(filterByDiet(all, 'allergie aux arachides')).toBe(all);
  });

  it('marks the places that suit every restriction', () => {
    const matching = (diet: string) => titles(filterByDiet(all, diet).filter((i) => i.dietMatch));
    expect(matching('vegetarian')).toEqual(['Bioveggy']);
    expect(matching('vegetarian, gluten_free')).toEqual([]);
  });

  it('leaves the other categories and the imported places alone', () => {
    const kept = [place('BBQ class', 'activité'), { ...steak, imported: true }];
    expect(filterByDiet(kept, 'vegan')).toEqual(kept);
  });
});

describe('planItinerary', () => {
  // The restaurants without a price of the user feedback, closer than the affordable ones.
  const input: PlannerInput = {
    numDays: 5,
    intensity: 'balanced',
    averagePrice: 'budget',
    interests: [],
    dietaryRestrictions: 'vegetarian',
    center: PARIS,
    hotels: [
      place('Crillon', 'hotel', { km: 0, subcategory: ['luxe'], liked: true }),
      place('Hôtel de Genève', 'hotel', { km: 3 }),
    ],
    activities: Array.from({ length: 12 }, (_, i) =>
      place(`Visite ${i}`, 'activité', { km: i / 2, price: '€' }),
    ),
    restaurants: [
      restaurant('Bulgogi', { km: 0, price: '€' }),
      restaurant('Sormani', { km: 0, url: MICHELIN }),
      restaurant('Maison Rostang', { km: 0, url: MICHELIN }),
      restaurant('La Scène Thélème', { km: 0, subcategory: ['gastronomique'] }),
      restaurant('Café Mirabelle', { km: 3 }),
      restaurant('Le Libanais', { km: 4 }),
      restaurant('Bioveggy', { km: 6, price: '€€', subcategory: ['vegetarienne'] }),
    ],
  };
  const planned = (overrides: Partial<PlannerInput> = {}) => {
    const { days } = planItinerary({ ...input, ...overrides });
    return { days, names: new Set(titles(days.flat())) };
  };

  it('never plans a place the diet or the budget rules out', () => {
    const { days, names } = planned();
    for (const name of ['Crillon', 'Bulgogi', 'Sormani', 'Maison Rostang', 'La Scène Thélème']) {
      expect(names).not.toContain(name);
    }
    expect(names).toContain('Hôtel de Genève');
    // Two meals a day still, the restaurant that suits the diet first.
    for (const day of days) {
      expect(day.filter((i) => i.category === 'restaurant')).toHaveLength(2);
    }
    expect(days[0]!.find((i) => i.category === 'restaurant')!.title).toBe('Bioveggy');
  });

  it('leaves the meal out rather than break the diet', () => {
    const { names } = planned({ restaurants: [restaurant('Bulgogi', { price: '€' })] });
    expect(names).not.toContain('Bulgogi');
  });
});
