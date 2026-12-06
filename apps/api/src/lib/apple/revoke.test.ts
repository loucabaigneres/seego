import { generateKeyPairSync } from 'node:crypto';
import { UnsecuredJWT } from 'jose';
import { describe, expect, it, vi } from 'vitest';
import { revokeAppleAccess } from './revoke.js';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const key = {
  teamId: 'TEAM123',
  keyId: 'KEY456',
  privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
};
const base = {
  appleSubject: 'apple-user-1',
  bundleId: 'fr.seego.app',
  servicesId: 'fr.seego.web',
  key,
};

const idToken = (sub: string) => new UnsecuredJWT({}).setSubject(sub).encode();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ok = () => new Response(null, { status: 200 });
/** Apple's answer to the code exchange, for the given Apple ID. */
const exchanged = (sub: string) =>
  json({ refresh_token: 'refresh-1', access_token: 'access-1', id_token: idToken(sub) });

const formOf = (call: unknown[]) =>
  Object.fromEntries(new URLSearchParams(String((call[1] as RequestInit).body)));

describe('revokeAppleAccess', () => {
  it("from the iOS app: exchanges the code (bundle ID), then revokes this account's token", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(exchanged('apple-user-1'))
      .mockResolvedValueOnce(ok());

    const result = await revokeAppleAccess({
      ...base,
      authorizationCode: 'code-1',
      storedRefreshToken: 'stored-1',
      fetchImpl,
    });

    expect(result).toEqual({ status: 'revoked', via: 'authorization-code' });
    const [tokenCall, revokeCall] = fetchImpl.mock.calls;
    expect(tokenCall![0]).toBe('https://appleid.apple.com/auth/token');
    expect(formOf(tokenCall!)).toMatchObject({
      client_id: 'fr.seego.app',
      grant_type: 'authorization_code',
      code: 'code-1',
    });
    expect(revokeCall![0]).toBe('https://appleid.apple.com/auth/revoke');
    expect(formOf(revokeCall!)).toMatchObject({
      client_id: 'fr.seego.app',
      token: 'refresh-1',
      token_type_hint: 'refresh_token',
    });
  });

  it('confirmed with another Apple ID: leaves it alone and revokes the stored token', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(exchanged('someone-else'))
      .mockResolvedValueOnce(ok());

    const result = await revokeAppleAccess({
      ...base,
      authorizationCode: 'code-1',
      storedRefreshToken: 'stored-1',
      fetchImpl,
    });

    expect(result).toEqual({ status: 'revoked', via: 'stored-token' });
    expect(formOf(fetchImpl.mock.calls[1]!)).toMatchObject({
      client_id: 'fr.seego.web',
      token: 'stored-1',
    });
  });

  it('another Apple ID and no stored token: revokes nothing', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(exchanged('someone-else'));

    await expect(
      revokeAppleAccess({
        ...base,
        authorizationCode: 'code-1',
        storedRefreshToken: null,
        fetchImpl,
      }),
    ).resolves.toEqual({ status: 'skipped', reason: 'other-apple-id' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('from the web: revokes the stored refresh token as the Services ID', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(ok());

    const result = await revokeAppleAccess({
      ...base,
      authorizationCode: undefined,
      storedRefreshToken: 'stored-1',
      fetchImpl,
    });

    expect(result).toEqual({ status: 'revoked', via: 'stored-token' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(formOf(fetchImpl.mock.calls[0]!)).toMatchObject({
      client_id: 'fr.seego.web',
      token: 'stored-1',
      token_type_hint: 'refresh_token',
    });
  });

  it('skips, calling nothing, without an Apple account or without anything to revoke', async () => {
    const fetchImpl = vi.fn();
    await expect(
      revokeAppleAccess({
        ...base,
        appleSubject: null,
        authorizationCode: 'code-1',
        storedRefreshToken: 'stored-1',
        fetchImpl,
      }),
    ).resolves.toEqual({ status: 'skipped', reason: 'no-apple-account' });
    await expect(
      revokeAppleAccess({
        ...base,
        authorizationCode: undefined,
        storedRefreshToken: null,
        fetchImpl,
      }),
    ).resolves.toEqual({ status: 'skipped', reason: 'no-token' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports a refused code without trying to revoke', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(json({ error: 'invalid_grant' }, 400));
    await expect(
      revokeAppleAccess({ ...base, authorizationCode: 'old', storedRefreshToken: null, fetchImpl }),
    ).resolves.toEqual({ status: 'failed', step: 'token', httpStatus: 400 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('bounds every call to Apple, and never throws when Apple is unreachable', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new DOMException('timed out', 'TimeoutError'));

    await expect(
      revokeAppleAccess({
        ...base,
        authorizationCode: undefined,
        storedRefreshToken: 'stored-1',
        fetchImpl,
      }),
    ).resolves.toEqual({ status: 'failed', step: 'network' });
    expect((fetchImpl.mock.calls[0]![1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });
});
