/**
 * The "Pourquoi {ville}" paragraph built by code: the user's tastes, which of them the city has,
 * then what else it has that the user liked. Used when the AI text cannot be written
 * (`summary.ts`); built from the model's figures, so it never says anything untrue.
 */

export interface Taste {
  feature: string;
  label: string;
  /** Share of the city's places that have it (1 for its setting: coast, nature…). */
  share: number;
}

export interface ExplanationInput {
  city: string;
  /** What the user likes most over the whole session, most telling first. */
  userTastes: Taste[];
  /** What explains this city the most among what the user liked. */
  cityTastes: Taste[];
  /** Average high of the travel month, and that month (1-12). */
  tempHighC: number | null;
  month: number | null;
  /** Names of the places liked in this city. */
  likedNames: string[];
}

export const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** A city setting, as a taste ("tes coups de cœur vont vers…") and as a fact about the city. */
const SETTINGS: Record<string, { taste: string; city: string }> = {
  'decor:coast': { taste: 'le bord de mer', city: 'elle est en bord de mer' },
  'decor:nature': { taste: 'la nature', city: 'elle est entourée de nature' },
  'decor:countryside': { taste: 'la campagne', city: 'elle est à la campagne' },
  'decor:city': { taste: 'les villes', city: 'c’est une vraie ville' },
};

/** Below this share of its places, a taste does not say much about a city. */
const MIN_SHARE = 0.1;

function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} et ${items.at(-1)}`;
}

/** A tag as plain words, never quoted as is: "Nature & paysages" becomes "nature & paysages". */
const plain = (taste: Taste) => taste.label.toLowerCase();

export function explainDestination(input: ExplanationInput): string {
  const sentences: string[] = [];

  if (input.userTastes.length > 0) {
    const tastes = input.userTastes.map((taste) => SETTINGS[taste.feature]?.taste ?? plain(taste));
    sentences.push(`Tes coups de cœur vont surtout vers ${list(tastes)}.`);
  }

  // The user's tastes this city has a fair share of.
  const matches = input.userTastes.filter((taste) => taste.share >= MIN_SHARE);
  const settings = matches.flatMap((taste) => SETTINGS[taste.feature]?.city ?? []);
  const others = matches
    .filter((taste) => !(taste.feature in SETTINGS))
    .sort((a, b) => b.share - a.share)
    .map(plain);
  if (settings.length > 0) {
    const more = others.length > 0 ? `, avec de quoi te plaire côté ${list(others)}` : '';
    sentences.push(`${input.city} coche ces cases : ${list(settings)}${more}.`);
  } else if (others.length > 0) {
    sentences.push(`${input.city} a de quoi te plaire côté ${list(others)}.`);
  }

  // What else explains the city, among what the user liked elsewhere.
  const userFeatures = new Set(input.userTastes.map((taste) => taste.feature));
  const extras = input.cityTastes
    .filter((taste) => !userFeatures.has(taste.feature) && taste.share >= MIN_SHARE)
    .slice(0, 2)
    .map(plain);
  if (extras.length > 0) {
    sentences.push(
      matches.length > 0
        ? `Elle a aussi d’autres choses que tu as aimées, côté ${list(extras)}.`
        : `${input.city} réunit des choses que tu as aimées, côté ${list(extras)}.`,
    );
  }

  if (input.tempHighC !== null && input.month !== null) {
    sentences.push(`En ${MONTHS[input.month - 1]}, il y fait ${input.tempHighC} °C en moyenne.`);
  }

  const names = input.likedNames;
  if (names.length === 1) {
    sentences.push(`Tu y as déjà aimé ${names[0]}.`);
  } else if (names.length === 2) {
    sentences.push(`Tu y as déjà aimé ${names[0]} et ${names[1]}.`);
  } else if (names.length > 2) {
    sentences.push(`Tu y as déjà aimé ${names.length} lieux, dont ${names[0]} et ${names[1]}.`);
  }

  return sentences.length > 0
    ? sentences.join(' ')
    : `Les lieux que tu as aimés ressemblent à ce que propose ${input.city}.`;
}
