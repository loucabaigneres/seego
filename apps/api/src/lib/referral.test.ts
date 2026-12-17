import { describe, expect, it, vi } from 'vitest';

vi.mock('../env.js', () => ({ env: { FRONTEND_URL: 'https://app.seego.fr/' } }));
vi.mock('./db.js', () => ({ db: {} }));

const { rankReferrers, referralSummary, referralUrl } = await import('./referral.js');

const row = (email: string, referrals: number) => ({
  leadId: email,
  email,
  referralCode: 'abcd1234',
  referrals,
});

describe('rankReferrers', () => {
  it('ranks by referrals and shares ranks on ties', () => {
    const ranked = rankReferrers([row('c@x', 1), row('a@x', 3), row('b@x', 1), row('d@x', 5)]);
    expect(ranked.map((r) => [r.email, r.rank])).toEqual([
      ['d@x', 1],
      ['a@x', 2],
      ['b@x', 3],
      ['c@x', 3],
    ]);
  });

  it('leaves members without referrals unranked', () => {
    expect(rankReferrers([row('a@x', 0), row('b@x', 2)]).map((r) => r.rank)).toEqual([1, null]);
  });
});

describe('referralSummary', () => {
  it('describes the rank', () => {
    expect(referralSummary({ rank: 1, referrals: 1 })).toBe(
      'Tu es 1er du classement avec 1 ami inscrit grâce à toi.',
    );
    expect(referralSummary({ rank: 4, referrals: 2 })).toBe(
      'Tu es 4e du classement avec 2 amis inscrits grâce à toi.',
    );
  });

  it('invites unranked members to share', () => {
    expect(referralSummary({ rank: null, referrals: 0 })).toContain('partage ton lien');
  });
});

describe('referralUrl', () => {
  it('points at the web app', () => {
    expect(referralUrl('abcd1234')).toBe('https://app.seego.fr/?ref=abcd1234');
  });
});
