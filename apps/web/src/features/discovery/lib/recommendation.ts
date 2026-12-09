export const COUNTRY_FLAGS: Record<string, string> = {
  France: '🇫🇷',
  Italie: '🇮🇹',
  Espagne: '🇪🇸',
  Allemagne: '🇩🇪',
  Angleterre: '🇬🇧',
  'Royaume-Uni': '🇬🇧',
  Portugal: '🇵🇹',
  Grèce: '🇬🇷',
  Croatie: '🇭🇷',
};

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
