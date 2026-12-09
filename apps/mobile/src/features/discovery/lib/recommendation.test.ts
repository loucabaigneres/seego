import {
  progressLabel,
  proposedDestinations,
  relaxedSentence,
  type Destination,
  type DestinationResult,
} from './recommendation';

const rome = { city: 'Rome' } as Destination;
const result = (status: DestinationResult['status'], destinations: Destination[]) =>
  ({ status, destinations }) as DestinationResult;

describe('proposedDestinations', () => {
  it('returns the destinations when the result is ok', () => {
    expect(proposedDestinations(result('ok', [rome]))).toEqual([rome]);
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
