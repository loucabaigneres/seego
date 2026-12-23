import { beforeEach, describe, expect, it, vi } from 'vitest';

const searchAddresses = vi.hoisted(() => vi.fn());
vi.mock('../../lib/photon.js', () => ({
  PHOTON_LANGS: ['fr', 'en', 'de'],
  PHOTON_SCOPES: ['address', 'destination'],
  searchAddresses,
}));

const { geoRouter } = await import('./geo.js');

function callerAs(role: string, id: string) {
  const user = { id, email: 'u1@seego.fr', role };
  return geoRouter.createCaller({ user, session: { user, session: {} } } as never);
}

describe('geo.autocomplete', () => {
  beforeEach(() => {
    searchAddresses.mockReset();
    searchAddresses.mockResolvedValue([]);
  });

  it('is for creators only', async () => {
    await expect(
      callerAs('traveler', 'traveler').autocomplete({ q: 'paris' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('trims the query and searches in French by default', async () => {
    await callerAs('creator', 'trim').autocomplete({ q: '  paris ' });
    expect(searchAddresses).toHaveBeenCalledWith('paris', 'fr', 'address');
  });

  it('searches destinations on request', async () => {
    await callerAs('creator', 'scope').autocomplete({ q: 'ita', scope: 'destination' });
    expect(searchAddresses).toHaveBeenCalledWith('ita', 'fr', 'destination');
  });

  it('refuses a query that is too short', async () => {
    await expect(callerAs('creator', 'short').autocomplete({ q: ' pa ' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(searchAddresses).not.toHaveBeenCalled();
  });

  it('tells a Photon failure from an empty result', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    searchAddresses.mockRejectedValueOnce(new Error('Photon 503'));
    await expect(callerAs('creator', 'down').autocomplete({ q: 'paris' })).rejects.toMatchObject({
      code: 'BAD_GATEWAY',
      message: 'La recherche d’adresse est indisponible. Réessaie dans un instant.',
    });
  });

  it('allows 60 searches a minute per creator', async () => {
    const caller = callerAs('creator', 'busy');
    for (let i = 0; i < 60; i++) await caller.autocomplete({ q: 'paris' });
    await expect(caller.autocomplete({ q: 'paris' })).rejects.toMatchObject({
      code: 'TOO_MANY_REQUESTS',
    });
  });
});
