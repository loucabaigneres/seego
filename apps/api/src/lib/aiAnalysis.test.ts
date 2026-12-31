import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';

import { analyzeInspiration, type InspirationAnalysis } from './aiAnalysis.js';

// CI has no .env: aiProvider.ts loads env.ts, which would exit. Each test passes its own model.
vi.mock('./aiProvider.js', () => ({ getAnalysisModel: vi.fn() }));

type Place = InspirationAnalysis['places'][number];

const place = (name: string, city: string | null, country: string | null = null): Place => ({
  name,
  city,
  country,
  address: null,
  description: null,
  category: null,
});

const analyze = async (places: Place[]) => {
  const answer = { summary: 'Résumé.', type: null, city: null, places, tags: ['#Plage', 'plage'] };
  const model = new MockLanguageModelV4({
    doGenerate: {
      content: [{ type: 'text', text: JSON.stringify(answer) }],
      finishReason: { unified: 'stop', raw: 'stop' },
      usage: {
        inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 10, text: 10, reasoning: 0 },
      },
      warnings: [],
    },
  });
  return analyzeInspiration({ caption: 'Une légende', images: [] }, model);
};

describe('analyzeInspiration', () => {
  it('drops the places the model could not name', async () => {
    const { places } = await analyze([
      place('Hôtel à Mykonos', 'Mykonos', 'Grèce'),
      place('Restaurant', 'Paris'),
      place('Villa in Bali', null, 'Bali'),
    ]);
    expect(places).toEqual([]);
  });

  it.each([
    ['Hôtel de Paris', 'Paris'],
    ['Musée de Grenoble', 'Grenoble'],
    ['Le Bar à Huîtres', 'Paris'],
    ['Venise', 'Venise'],
    ['Altro Frenchie', 'Paris'],
  ])('keeps the real name « %s »', async (name, city) => {
    const { places } = await analyze([place(name, city)]);
    expect(places.map((p) => p.name)).toEqual([name]);
  });

  it('cleans the tags', async () => {
    expect((await analyze([])).tags).toEqual(['plage']);
  });
});
