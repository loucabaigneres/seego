import {
  progressLabel,
  proposedDestinations,
  relaxedSentence,
  undecidedSentence,
  type Destination,
  type DestinationResult,
} from './recommendation';

const rome = { city: 'Rome' } as Destination;
const result = (status: DestinationResult['status'], destinations: Destination[]) =>
  ({ status, destinations }) as DestinationResult;

describe('proposedDestinations', () => {
  it('returns the destinations when the result is ok, or still undecided', () => {
    expect(proposedDestinations(result('ok', [rome]))).toEqual([rome]);
    expect(proposedDestinations(result('undecided', [rome]))).toEqual([rome]);
  });

  it('returns none while the swipes are not telling enough', () => {
    expect(proposedDestinations(undefined)).toEqual([]);
    expect(proposedDestinations(result('not_enough', [rome]))).toEqual([]);
  });
});

describe('progressLabel', () => {
  it('follows the progress', () => {
    expect(progressLabel(0.1, false)).toBe('Like ce qui te fait envie');
    expect(progressLabel(0.3, false)).toBe('On cerne tes envies');
    expect(progressLabel(0.7, false)).toBe('On y est presque');
    expect(progressLabel(0.7, true)).toBe('Ta destination est prête');
  });
});

describe('relaxedSentence', () => {
  it('is null when no filter was relaxed', () => {
    expect(relaxedSentence([])).toBeNull();
  });

  it('lists the relaxed filters', () => {
    expect(relaxedSentence(['travel', 'budget'])).toBe(
      'Peu de villes collaient à tous tes critères : on a élargi le temps de trajet et le budget.',
    );
  });
});

describe('undecidedSentence', () => {
  it('tells how many likes the closest city still needs', () => {
    expect(undecidedSentence({ city: 'Ibiza', missingLikes: 2 })).toBe(
      'Aucune ville ne se détache encore de tes coups de cœur. Encore 2 coups de cœur à Ibiza ' +
        'pour la confirmer. Continue à swiper, ou choisis parmi ces pistes.',
    );
    expect(undecidedSentence({ city: 'Ibiza', missingLikes: 1 })).toContain(
      'Encore 1 coup de cœur',
    );
  });

  it('stays general without a city to confirm', () => {
    expect(undecidedSentence(null)).toBe(
      'Aucune ville ne se détache encore de tes coups de cœur. Continue à swiper, ou choisis ' +
        'parmi ces pistes.',
    );
  });
});
