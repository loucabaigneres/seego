import { describe, expect, it } from 'vitest';

import {
  cityPersona,
  evaluate,
  favouriteCities,
  neutralSpread,
  playLegacySession,
  syntheticCatalogue,
  tastePersona,
} from './simulator.js';

// Seeded: the same sessions on every run, so the thresholds below never flicker.
const catalogue = syntheticCatalogue();
const RUNS = 30;

const personas = [
  cityPersona(catalogue.cityById.get(3)!, 0.8, 0.15),
  cityPersona(catalogue.cityById.get(6)!, 0.6, 0.25),
  tastePersona(['theme:musees'], 0.8, 0.15),
  tastePersona(['ambiance:calme'], 0.7, 0.2),
];

describe('persona simulator', () => {
  it('knows the favourite city of each persona', () => {
    expect([...favouriteCities(catalogue, personas[0])]).toEqual([3]);
    expect([...favouriteCities(catalogue, personas[2])]).toEqual([2]);
  });

  it('finds the favourite of a persona with clear tastes', { timeout: 60_000 }, () => {
    for (const persona of [personas[0], personas[2]]) {
      const result = evaluate(catalogue, persona, RUNS);
      // The activities of the synthetic catalogue are no more typical of their city than its
      // restaurants: opening with them costs a little here, it pays on the real catalogue.
      expect(result.top1, persona.name).toBeGreaterThanOrEqual(0.85);
      expect(result.top3, persona.name).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('does at least as well as the first algorithm', { timeout: 60_000 }, () => {
    let model = 0;
    let legacy = 0;
    for (const persona of personas) {
      model += evaluate(catalogue, persona, RUNS).top1;
      legacy += evaluate(catalogue, persona, RUNS, playLegacySession).top1;
    }
    expect(model).toBeGreaterThanOrEqual(legacy);
  });

  it('favours no city for a persona without preference', { timeout: 60_000 }, () => {
    const { maxShare, uniformShare } = neutralSpread(catalogue, 60);
    expect(maxShare).toBeLessThanOrEqual(3 * uniformShare);
  });
});
