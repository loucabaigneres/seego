import { normalize } from './scoring.js';
import type { ItinItem } from './types.js';

/**
 * Dietary restrictions as a filter on the restaurants, ahead of the planner.
 *
 * The catalog only knows the kind of cuisine and a short text, never the full menu. So a
 * restaurant is ruled out when what it is known for contradicts the diet (a barbecue for a
 * vegetarian), one that says it suits the diet goes first (`dietMatch`), and the others stay
 * possible. It cannot promise that every dish suits, let alone cover an allergy.
 */
interface DietRule {
  /** Finds the diet in the trip's answers: the option ids and the free text, normalized. */
  answer: RegExp;
  /** Cuisine slugs of the catalog (`vocabulary`) that contradict it. */
  avoid: string[];
  /** Also rules out the restaurants whose text is all about meat. */
  avoidMeat: boolean;
  /** Cuisine slugs and words of the text that say the place suits the diet. */
  matchCuisines: string[];
  matchText: RegExp;
}

const MEAT = 'viandes-grillades';
const SEAFOOD = 'fruits-de-mer';

const DIET_RULES: DietRule[] = [
  {
    answer: /vegetari|vegan|vegetalien|sans viande/,
    avoid: [MEAT, SEAFOOD],
    avoidMeat: true,
    matchCuisines: ['vegetarienne'],
    matchText: /vegetari|vegan|vegetal/,
  },
  {
    answer: /gluten|coeliaque|cœliaque/,
    avoid: ['pizza', 'patisserie-glacier'],
    avoidMeat: false,
    matchCuisines: [],
    matchText: /(sans|free).gluten|gluten.free/,
  },
  {
    answer: /halal/,
    avoid: [MEAT, 'bar-vins'],
    avoidMeat: true,
    matchCuisines: [],
    matchText: /halal/,
  },
  {
    answer: /kosher|casher|kasher/,
    avoid: [MEAT, SEAFOOD],
    avoidMeat: true,
    matchCuisines: [],
    matchText: /kosher|casher|kasher/,
  },
];

/**
 * Meat as the point of the place. Not "grillades" alone: a Lebanese table that serves mezze and
 * grills suits a vegetarian.
 */
const MEAT_TEXT =
  /\b(barbecue|bbq|bulgogi|smokehouse|steak ?house|grill|(les|ses|des|une|de la) viandes?)\b/;

function dietRules(dietaryRestrictions: string | null | undefined): DietRule[] {
  const answers = normalize(dietaryRestrictions ?? '');
  return DIET_RULES.filter((rule) => rule.answer.test(answers));
}

/**
 * The places that suit the trip's diet, those that say so marked with `dietMatch`. Only
 * restaurants of the catalog are filtered: the user chose the places they imported themselves.
 */
export function filterByDiet(
  items: ItinItem[],
  dietaryRestrictions: string | null | undefined,
): ItinItem[] {
  const rules = dietRules(dietaryRestrictions);
  if (rules.length === 0) return items;

  return items.flatMap((item) => {
    if (item.category !== 'restaurant' || item.imported) return [item];
    const cuisines = item.subcategory ?? [];
    const text = normalize([item.title, item.locationName, item.description].join(' '));

    let matches = 0;
    for (const rule of rules) {
      if (rule.matchCuisines.some((c) => cuisines.includes(c)) || rule.matchText.test(text)) {
        matches += 1;
      } else if (
        rule.avoid.some((c) => cuisines.includes(c)) ||
        (rule.avoidMeat && MEAT_TEXT.test(text))
      ) {
        return [];
      }
    }
    return [{ ...item, dietMatch: matches === rules.length }];
  });
}
