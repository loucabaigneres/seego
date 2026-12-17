import { describe, expect, it, vi } from 'vitest';

vi.mock('../env.js', () => ({
  env: { BETTER_AUTH_SECRET: 'secret', BETTER_AUTH_URL: 'https://api.seego.fr' },
}));

const { createUnsubscribeToken, createVoteToken, verifyUnsubscribeToken, verifyVoteToken } =
  await import('./unsubscribe.js');

describe('signed e-mail tokens', () => {
  it('give back the address they were made for', () => {
    expect(verifyUnsubscribeToken(createUnsubscribeToken(' A@Seego.fr '))).toBe('a@seego.fr');
    expect(verifyVoteToken(createVoteToken('a@seego.fr'))).toBe('a@seego.fr');
  });

  it('only work for their own purpose', () => {
    expect(verifyUnsubscribeToken(createVoteToken('a@seego.fr'))).toBeNull();
    expect(verifyVoteToken(createUnsubscribeToken('a@seego.fr'))).toBeNull();
  });

  it('cannot be altered', () => {
    const [, signature] = createVoteToken('a@seego.fr').split('.');
    const other = Buffer.from('b@seego.fr').toString('base64url');
    expect(verifyVoteToken(`${other}.${signature}`)).toBeNull();
    expect(verifyVoteToken('apercu')).toBeNull();
  });
});
