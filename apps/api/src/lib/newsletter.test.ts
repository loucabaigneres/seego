import { describe, expect, it, vi } from 'vitest';

vi.mock('../env.js', () => ({
  env: { RESEND_API_KEY: 're_test', FRONTEND_URL: 'https://app.seego.fr' },
}));
vi.mock('./email.js', () => ({ resend: {} }));
vi.mock('./tables.js', () => ({ waitlistLeads: {} }));
vi.mock('./unsubscribe.js', () => ({
  buildUnsubscribeUrl: (email: string) => `https://api.seego.fr/unsubscribe?token=${email}`,
  createVoteToken: (email: string) => `vote-${email}`,
}));
vi.mock('./referral.js', () => ({
  referralUrl: (code: string) => `https://app.seego.fr/?ref=${code}`,
  referralSummary: ({ rank }: { rank: number | null }) => (rank ? `Rang ${rank}` : 'Aucun'),
}));

const { buildContactsCsv, contactProperties, isNewsletterSyncEnabled, ResendApiError, resendCall } =
  await import('./newsletter.js');

describe('buildContactsCsv', () => {
  it('writes one quoted row per lead with its opt-out state and properties', () => {
    expect(
      buildContactsCsv(
        [
          { email: 'a@seego.fr', unsubscribedAt: null },
          { email: 'b"x@seego.fr', unsubscribedAt: new Date() },
        ],
        (email) => ({
          unsubscribe_url: `u${email.length}`,
          vote_token: 'v',
          referral_url: 'r',
          referral_summary: 'Tu es "1er"',
        }),
      ),
    ).toBe(
      'email,unsubscribed,unsubscribe_url,vote_token,referral_url,referral_summary\n' +
        '"a@seego.fr",false,"u10","v","r","Tu es ""1er"""\n' +
        '"b""x@seego.fr",true,"u12","v","r","Tu es ""1er"""',
    );
  });
});

describe('contactProperties', () => {
  it('fills every property from the referral entry', () => {
    expect(contactProperties('a@seego.fr', { code: 'abc', rank: 2, referrals: 3 })).toEqual({
      unsubscribe_url: 'https://api.seego.fr/unsubscribe?token=a@seego.fr',
      vote_token: 'vote-a@seego.fr',
      referral_url: 'https://app.seego.fr/?ref=abc',
      referral_summary: 'Rang 2',
    });
  });

  it('falls back to the web app without a referral code', () => {
    expect(contactProperties('a@seego.fr', null).referral_url).toBe('https://app.seego.fr');
  });
});

describe('resendCall', () => {
  it('returns the data of a successful call', async () => {
    await expect(resendCall(async () => ({ data: { id: '1' }, error: null }))).resolves.toEqual({
      id: '1',
    });
  });

  it('throws a ResendApiError carrying the Resend error name', async () => {
    const call = resendCall(async () => ({
      data: null,
      error: { name: 'not_found', message: 'Contact not found' },
    }));
    await expect(call).rejects.toBeInstanceOf(ResendApiError);
    await expect(call).rejects.toMatchObject({ code: 'not_found' });
  });

  it('retries when rate-limited', async () => {
    vi.useFakeTimers();
    const fn = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { name: 'rate_limit_exceeded', message: '' } })
      .mockResolvedValueOnce({ data: 'ok', error: null });
    const result = resendCall(fn);
    await vi.runAllTimersAsync();
    await expect(result).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});

describe('sync guard', () => {
  it('stays off without a waitlist segment (staging, local)', () => {
    expect(isNewsletterSyncEnabled()).toBe(false);
  });
});
