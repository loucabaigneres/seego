import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';

import {
  cleanSummary,
  type SummaryInput,
  summaryPrompt,
  writeDestinationSummary,
} from './summary.js';

// CI has no .env: aiProvider.ts loads env.ts, which would exit. Each test passes its own model.
vi.mock('../aiProvider.js', () => ({ getAnalysisModel: vi.fn() }));

const mykonos: SummaryInput = {
  city: 'Mykonos',
  country: 'Grèce',
  userTastes: [
    { feature: 'decor:coast', label: 'Bord de mer', share: 1 },
    { feature: 'theme:luxe', label: 'Haut de gamme', share: 0.47 },
    { feature: 'theme:nature-paysages', label: 'Nature & paysages', share: 0.05 },
  ],
  cityTastes: [{ feature: 'ambiance:vue-mer', label: 'Vue mer', share: 0.12 }],
  tempHighC: 27,
  month: 8,
  likedNames: ['Croisière en catamaran', 'Amazon Resort'],
  likedPlaces: [
    { name: 'Croisière en catamaran', kind: 'activité' },
    { name: 'Amazon Resort', kind: 'hôtel' },
  ],
  suggestedPlaces: [{ name: 'White Pearl', kind: 'hôtel' }],
};

const PARAGRAPH =
  'Tes coups de cœur vont vers la mer et les adresses soignées. Mykonos coche ces cases : ' +
  'ses criques, ses hôtels chic et ses couchers de soleil sur la mer Égée. En août, il y fait ' +
  '27 °C, idéal pour retrouver la croisière en catamaran que tu as aimée.';

function modelAnswering(text: string, finish: 'stop' | 'length' = 'stop') {
  return new MockLanguageModelV4({
    doGenerate: {
      content: [{ type: 'text', text }],
      finishReason: { unified: finish, raw: finish },
      usage: {
        inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 10, text: 10, reasoning: 0 },
      },
      warnings: [],
    },
  });
}

describe('summaryPrompt', () => {
  it('gives the facts in words, without percentages', () => {
    const prompt = summaryPrompt(mykonos);
    expect(prompt).toContain('Ville : Mykonos (Grèce)');
    expect(prompt).toContain('Mois du voyage : août, 27 °C en moyenne');
    expect(prompt).toContain('- Haut de gamme : très présent');
    expect(prompt).toContain('- Nature & paysages : peu présent');
    expect(prompt).toContain('Autres points forts de la ville parmi ce qu’il a aimé : Vue mer');
    expect(prompt).toContain('Croisière en catamaran (activité) ; Amazon Resort (hôtel)');
    expect(prompt).not.toMatch(/%/);
  });
});

describe('cleanSummary', () => {
  it('unquotes the paragraph and replaces dashes', () => {
    expect(cleanSummary(`« ${PARAGRAPH.replace('Mykonos coche', 'Mykonos — elle coche')} »`)).toBe(
      PARAGRAPH.replace('Mykonos coche', 'Mykonos, elle coche'),
    );
  });

  it('refuses a list or a text too short', () => {
    expect(cleanSummary('Trop court.')).toBeNull();
    expect(cleanSummary(`- ${PARAGRAPH}`)).toBeNull();
    expect(cleanSummary(`${PARAGRAPH}\n\n${PARAGRAPH}`)).toBeNull();
  });
});

describe('writeDestinationSummary', () => {
  it('returns the model paragraph', async () => {
    const model = modelAnswering(PARAGRAPH);
    await expect(writeDestinationSummary(mykonos, model)).resolves.toEqual({
      text: PARAGRAPH,
      generated: true,
    });
    expect(JSON.stringify(model.doGenerateCalls[0].prompt)).toContain('Mykonos');
  });

  it('falls back to the text built by code when the answer is cut or the call fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const cut = await writeDestinationSummary(mykonos, modelAnswering(PARAGRAPH, 'length'));
    expect(cut.generated).toBe(false);
    expect(cut.text).toMatch(/^Tes coups de cœur vont surtout vers le bord de mer/);

    const failing = new MockLanguageModelV4({
      doGenerate: () => Promise.reject(new Error('quota')),
    });
    const failed = await writeDestinationSummary(mykonos, failing);
    expect(failed.generated).toBe(false);
    warn.mockRestore();
  });
});
