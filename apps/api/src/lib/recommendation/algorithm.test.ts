import { describe, expect, it } from 'vitest';

import { isVetoed, rankDestinations, recommend, VETO_MIN_SKIPS } from './algorithm.js';
import type { DiscoveryItem, SwipeRecord } from './algorithm.js';

// ─── Test fixtures ─────────────────────────────────────────────────────────────

let idCounter = 0;
function makeItem(
  city: string,
  country: string,
  subcategory: string[] = [],
  category = 'hotel',
): DiscoveryItem {
  idCounter += 1;
  return {
    id: `item-${idCounter}`,
    locationName: `${city} place ${idCounter}`,
    url: `https://example.com/${idCounter}`,
    mainMediaUrl: 'https://example.com/img.jpg',
    carousselUrls: [],
    description: 'desc',
    country,
    city,
    coordinates: null,
    tags: { category, subcategory },
  };
}

function swipe(
  item: DiscoveryItem,
  liked: boolean,
  viewDurationMs: number | null = 2000,
): SwipeRecord {
  return { item, liked, viewDurationMs };
}

// A small catalog spanning several cities.
function buildCatalog(): DiscoveryItem[] {
  const items: DiscoveryItem[] = [];
  for (let i = 0; i < 8; i++) items.push(makeItem('Rome', 'Italie', ['spa', 'terrasse']));
  for (let i = 0; i < 8; i++) items.push(makeItem('Paris', 'France', ['bar', 'restaurant']));
  for (let i = 0; i < 8; i++) items.push(makeItem('Berlin', 'Allemagne', ['piscine']));
  for (let i = 0; i < 5; i++) items.push(makeItem('Madrid', 'Espagne', ['spa']));
  return items;
}

// ─── Tests ──────────────────────────────────────────────────────────────────────

describe('recommend', () => {
  it('returns no_data with no swipes', () => {
    const catalog = buildCatalog();
    expect(recommend([], catalog).status).toBe('no_data');
  });

  it('ranks the most-liked city first', () => {
    const catalog = buildCatalog();
    const rome = catalog.filter((i) => i.city === 'Rome');
    const paris = catalog.filter((i) => i.city === 'Paris');
    const history = [
      ...rome.slice(0, 6).map((i) => swipe(i, true, 1500)),
      ...paris.slice(0, 3).map((i) => swipe(i, false, 1000)),
    ];
    const result = recommend(history, catalog);
    expect(result.status).toBe('ok');
    expect(result.destinations[0].city).toBe('Rome');
    expect(result.destinations[0].country).toBe('Italie');
  });

  it('vetoes a city whose skips clearly outnumber its likes', () => {
    const catalog = buildCatalog();
    const berlin = catalog.filter((i) => i.city === 'Berlin');
    const rome = catalog.filter((i) => i.city === 'Rome');
    const history = [
      ...berlin.slice(0, VETO_MIN_SKIPS).map((i) => swipe(i, false, 1000)),
      ...rome.slice(0, 5).map((i) => swipe(i, true, 1500)),
    ];
    const result = recommend(history, catalog);
    expect(result.vetoedCities).toContain('Berlin');
    expect(result.destinations.some((d) => d.city === 'Berlin')).toBe(false);

    const ranked = rankDestinations(history, catalog);
    expect(ranked.find((d) => d.city === 'Berlin')?.vetoed).toBe(true);
  });

  it('keeps a liked city that was also skipped a few times', () => {
    const catalog = buildCatalog();
    const rome = catalog.filter((i) => i.city === 'Rome');
    const history = [
      ...rome.slice(0, 5).map((i) => swipe(i, true)),
      ...rome.slice(5, 7).map((i) => swipe(i, false)),
    ];
    const result = recommend(history, catalog);
    expect(result.vetoedCities).not.toContain('Rome');
    expect(result.destinations[0].city).toBe('Rome');
  });
});

describe('isVetoed', () => {
  it('needs several skips and far more skips than likes', () => {
    expect(isVetoed(0, 2)).toBe(false);
    expect(isVetoed(0, 3)).toBe(true);
    expect(isVetoed(1, 3)).toBe(true);
    expect(isVetoed(2, 5)).toBe(false);
    expect(isVetoed(5, 2)).toBe(false);
  });
});

describe('size bias', () => {
  it('does not favour the city with more places for a neutral user', () => {
    const items: DiscoveryItem[] = [];
    for (let i = 0; i < 40; i++) items.push(makeItem('Annecy', 'France', ['calme']));
    for (let i = 0; i < 5; i++) items.push(makeItem('Mykonos', 'Grèce', ['calme']));
    // A like on a tag both cities share: neither city should pull ahead.
    const liked = makeItem('Ailleurs', 'Nulle part', ['calme']);
    const ranked = rankDestinations([swipe(liked, true)], [...items, liked]);
    const annecy = ranked.find((d) => d.city === 'Annecy')!;
    const mykonos = ranked.find((d) => d.city === 'Mykonos')!;
    expect(annecy.score).toBeCloseTo(mykonos.score);
  });

  it('ignores comfort amenities', () => {
    const items = [makeItem('Rome', 'Italie', ['parking']), makeItem('Paris', 'France', ['calme'])];
    const liked = makeItem('Ailleurs', 'Nulle part', ['parking']);
    const ranked = rankDestinations([swipe(liked, true)], [...items, liked]);
    expect(ranked.find((d) => d.city === 'Rome')!.score).toBe(0);
  });

  it('tells two cities with the same name apart', () => {
    const items = [makeItem('Valence', 'Espagne'), makeItem('Valence', 'France')];
    const ranked = rankDestinations([swipe(items[0], true)], items);
    expect(ranked[0].country).toBe('Espagne');
    expect(ranked[1].score).toBe(0);
  });
});

describe('confidence', () => {
  it('grows with swipe count and caps at 1', () => {
    const catalog = buildCatalog();
    const items = catalog.slice(0, 25);
    const r5 = recommend(
      items.slice(0, 5).map((i) => swipe(i, true)),
      catalog,
    );
    const r25 = recommend(
      items.map((i) => swipe(i, true)),
      catalog,
    );
    expect(r25.confidence).toBeGreaterThanOrEqual(r5.confidence);
    expect(r25.confidence).toBeLessThanOrEqual(1);
  });
});
