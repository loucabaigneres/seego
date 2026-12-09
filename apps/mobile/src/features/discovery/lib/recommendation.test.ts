import {
  confidenceLabel,
  confidencePercent,
  explanationLines,
  progressLabel,
  proposedDestinations,
  relaxedSentence,
  type Destination,
  type DestinationResult,
} from './recommendation';

const rome = {
  city: 'Rome',
  tempHighC: 24,
  tastes: [
    { feature: 'theme:musees', likedCount: 3, label: 'Musées' },
    { feature: 'ambiance:calme', likedCount: 1, label: 'Calme' },
  ],
} as Destination;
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

describe('confidence', () => {
  it('rounds to a percentage', () => {
    expect(confidencePercent(0.876)).toBe(88);
  });

  it('labels each threshold', () => {
    expect(confidenceLabel(49)).toBe('Première tendance');
    expect(confidenceLabel(50)).toBe('Tendance qui se confirme');
    expect(confidenceLabel(79)).toBe('Tendance qui se confirme');
    expect(confidenceLabel(80)).toBe('Destination trouvée');
  });
});

describe('explanationLines', () => {
  it('lists the tastes, then the temperature of the month', () => {
    expect(explanationLines(rome, 6)).toEqual([
      'Tu as aimé 3 lieux « Musées »',
      'Tu as aimé 1 lieu « Calme »',
      '24 °C en moyenne en juin',
    ]);
  });

  it('leaves the temperature out without a month', () => {
    expect(explanationLines(rome, null)).toHaveLength(2);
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
