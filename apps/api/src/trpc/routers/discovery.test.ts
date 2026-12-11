import { describe, expect, it, vi } from 'vitest';
import { regeneratedTripTitle } from './discovery.js';
import { DEFAULT_GROUP_TRIP_TITLE } from './group.js';

// CI has no .env: aiProvider.ts (loaded by the summary procedure) loads env.ts, which would exit.
vi.mock('../../lib/aiProvider.js', () => ({ getAnalysisModel: vi.fn() }));

describe('regeneratedTripTitle', () => {
  it('names an unnamed group trip after the city', () => {
    const current = { title: DEFAULT_GROUP_TRIP_TITLE, destination: null };
    expect(regeneratedTripTitle(current, 'Lisbonne')).toBe('Voyage à Lisbonne');
  });

  it('keeps a title the host chose', () => {
    const current = { title: 'Les 30 ans de Sam', destination: null };
    expect(regeneratedTripTitle(current, 'Lisbonne')).toBe('Les 30 ans de Sam');
  });

  it('follows the new city when the title was the previous automatic one', () => {
    const current = { title: 'Voyage à Rome', destination: 'Rome' };
    expect(regeneratedTripTitle(current, 'Lisbonne')).toBe('Voyage à Lisbonne');
  });

  it('names a trip with no title', () => {
    expect(regeneratedTripTitle({ title: null, destination: null }, 'Lisbonne')).toBe(
      'Voyage à Lisbonne',
    );
  });
});
