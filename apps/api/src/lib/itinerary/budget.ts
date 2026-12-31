import { MAX_PRICE_LEVEL } from './constants.js';
import { geoDistItem } from './geo.js';
import type { AveragePrice, GeoPoint, ItinItem } from './types.js';

/**
 * Price level (1 to 4) a place is filtered on, `null` when nothing tells it.
 *
 * Over 40 % of the restaurants have no price, the most expensive ones included (a starred
 * restaurant of the Michelin guide), so the missing level is estimated from what else is known.
 * A luxury hotel is never cheaper than level 3, whatever the price found on one date.
 */
export function budgetLevel(place: {
  category: string;
  price: string | null;
  subcategory: string[] | null;
  url: string | null;
}): number | null {
  const level = place.price ? place.price.length : null;
  const tags = place.subcategory ?? [];
  if (place.category === 'hotel' && tags.includes('luxe')) return Math.max(level ?? 0, 3);
  if (level !== null || place.category !== 'restaurant') return level;
  if (tags.includes('gastronomique')) return 4;
  if (place.url?.includes('guide.michelin.com')) return 3;
  return null;
}

/**
 * Keeps the places the trip's budget allows.
 *
 * Cities are small and some have nothing at the lowest prices, so the pool is topped up, liked
 * then nearest places first and only with as many as are missing:
 * - up to `wanted` places with the ones of unknown price;
 * - up to `needed` places, below which the planning would have holes, with the ones above the
 *   budget, cheapest level first.
 *
 * The places the user imported themselves are always kept.
 */
export function filterByBudget(
  items: ItinItem[],
  averagePrice: AveragePrice | null,
  { center, needed, wanted }: { center: GeoPoint; needed: number; wanted: number },
): ItinItem[] {
  if (!averagePrice || averagePrice === 'premium') return items;
  const max = MAX_PRICE_LEVEL[averagePrice];
  const level = (item: ItinItem) => item.budgetLevel ?? null;

  const kept = new Set(
    items.filter((i) => {
      if (i.imported) return true;
      // Unknown once the expensive places are estimated: fine unless the budget is tight.
      const known = level(i);
      return known === null ? averagePrice !== 'budget' : known <= max;
    }),
  );
  const topUp = (candidates: ItinItem[], target: number) => {
    const missing = target - kept.size;
    if (missing <= 0) return;
    [...candidates]
      .sort(
        (a, b) =>
          Number(b.liked) - Number(a.liked) || geoDistItem(a, center) - geoDistItem(b, center),
      )
      .slice(0, missing)
      .forEach((i) => kept.add(i));
  };

  topUp(
    items.filter((i) => !kept.has(i) && level(i) === null),
    wanted,
  );
  for (let above = max + 1; above <= 4; above++) {
    topUp(
      items.filter((i) => level(i) === above),
      needed,
    );
  }
  return items.filter((i) => kept.has(i));
}
