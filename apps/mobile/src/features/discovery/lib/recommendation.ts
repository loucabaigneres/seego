import type { RouterOutputs } from '@/lib/trpc';

export type DestinationResult = RouterOutputs['discovery']['result'];
export type Destination = DestinationResult['destinations'][number];
export type SessionProgress = DestinationResult['progress'];

/** The destinations to choose from, or none while the swipes are not telling enough. */
export function proposedDestinations(result: DestinationResult | undefined): Destination[] {
  return result?.status === 'ok' || result?.status === 'undecided' ? result.destinations : [];
}

/** Label of the progress bar above the deck. */
export function progressLabel(value: number, ready: boolean): string {
  if (ready) return 'Ta destination est prête';
  if (value >= 0.6) return 'On y est presque';
  if (value >= 0.25) return 'On cerne tes envies';
  return 'Like ce qui te fait envie';
}

const RELAXED_LABELS: Record<string, string> = {
  travel: 'le temps de trajet',
  budget: 'le budget',
  season: 'la saison',
};

/** Sentence telling which filters had to be relaxed, or null when none was. */
export function relaxedSentence(relaxed: readonly string[]): string | null {
  const labels = relaxed.map((filter) => RELAXED_LABELS[filter] ?? filter);
  if (labels.length === 0) return null;
  const list =
    labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} et ${labels.at(-1)}`;
  return `Peu de villes collaient à tous tes critères : on a élargi ${list}.`;
}

/** Why no destination is proposed as THE one yet, and what would confirm it. */
export function undecidedSentence(toConfirm: DestinationResult['toConfirm']): string {
  const lead = 'Aucune ville ne se détache encore de tes coups de cœur.';
  const end = 'Continue à swiper, ou choisis parmi ces pistes.';
  if (!toConfirm || toConfirm.missingLikes === 0) return `${lead} ${end}`;
  const likes =
    toConfirm.missingLikes > 1 ? `${toConfirm.missingLikes} coups de cœur` : '1 coup de cœur';
  return `${lead} Encore ${likes} à ${toConfirm.city} pour la confirmer. ${end}`;
}
