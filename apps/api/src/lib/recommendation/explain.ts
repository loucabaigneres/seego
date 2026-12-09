/**
 * The "Pourquoi {ville}" paragraph of a proposed destination: the user's tastes, how much the city
 * has of them, then what else it has that the user liked. Built from the model's figures, so it
 * never says anything untrue.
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

const MONTHS = [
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

const percent = (share: number) => `${Math.round(share * 100)} %`;
const quoted = (taste: Taste) => `« ${taste.label} »`;

/** "elle est en bord de mer, et « A » concerne 40 % de ses lieux, « B » 20 %" */
function cityFacts(tastes: Taste[]): string {
  const settings = tastes.flatMap((taste) => SETTINGS[taste.feature]?.city ?? []);
  const others = tastes
    .filter((taste) => !(taste.feature in SETTINGS))
    .sort((a, b) => b.share - a.share);
  const parts = [...settings];
  if (others.length > 0) {
    const [first, ...rest] = others;
    parts.push(
      [
        `${quoted(first)} concerne ${percent(first.share)} de ses lieux`,
        ...rest.map((taste) => `${quoted(taste)} ${percent(taste.share)}`),
      ].join(', '),
    );
  }
  return parts.join(', et ');
}

export function explainDestination(input: ExplanationInput): string {
  const sentences: string[] = [];

  if (input.userTastes.length > 0) {
    const tastes = input.userTastes.map((taste) => SETTINGS[taste.feature]?.taste ?? quoted(taste));
    sentences.push(`Tes coups de cœur vont surtout vers ${list(tastes)}.`);
  }

  // The user's tastes this city has a fair share of.
  const matches = input.userTastes.filter((taste) => taste.share >= MIN_SHARE);
  if (matches.length > 0) {
    sentences.push(`${input.city} coche ces cases : ${cityFacts(matches)}.`);
  }

  // What else explains the city, among what the user liked elsewhere.
  const userFeatures = new Set(input.userTastes.map((taste) => taste.feature));
  const extras = input.cityTastes
    .filter((taste) => !userFeatures.has(taste.feature) && taste.share >= MIN_SHARE)
    .slice(0, 2);
  if (extras.length > 0) {
    sentences.push(
      matches.length > 0
        ? `Elle a aussi d’autres choses que tu as aimées : ${cityFacts(extras)}.`
        : `${input.city} réunit des choses que tu as aimées : ${cityFacts(extras)}.`,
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
