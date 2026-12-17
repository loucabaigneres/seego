import { describe, expect, it } from 'vitest';

import { explainDestination, type ExplanationInput } from './explain.js';

const coast = { feature: 'decor:coast', label: 'Bord de mer', share: 1 };
const sport = { feature: 'theme:sport-aventure', label: 'Sport & aventure', share: 0.24 };
const nature = { feature: 'theme:nature-paysages', label: 'Nature & paysages', share: 0.18 };

const marbella: ExplanationInput = {
  city: 'Marbella',
  userTastes: [coast, nature, sport],
  cityTastes: [coast, sport, nature],
  tempHighC: 30,
  month: 8,
  likedNames: ['Casa Roberto'],
};

describe('explainDestination', () => {
  it('sums up the tastes, then which of them the city has, without quoting the tags', () => {
    expect(explainDestination(marbella)).toBe(
      'Tes coups de cœur vont surtout vers le bord de mer, nature & paysages et ' +
        'sport & aventure. Marbella coche ces cases : elle est en bord de mer, avec de quoi ' +
        'te plaire côté sport & aventure et nature & paysages. ' +
        'En août, il y fait 30 °C en moyenne. Tu y as déjà aimé Casa Roberto.',
    );
  });

  it('only claims the tastes the city has, and tells what else it has apart', () => {
    const text = explainDestination({
      city: 'Séville',
      userTastes: [
        { feature: 'decor:city', label: 'Ville', share: 1 },
        { feature: 'ambiance:chic', label: 'Chic', share: 0.04 },
      ],
      cityTastes: [{ feature: 'cuisine:tapas', label: 'Espagnole & tapas', share: 0.39 }],
      tempHighC: null,
      month: null,
      likedNames: ['A', 'B', 'C'],
    });
    expect(text).toBe(
      'Tes coups de cœur vont surtout vers les villes et une ambiance chic. Séville coche ces cases : ' +
        'c’est une vraie ville. Elle a aussi d’autres choses que tu as aimées, côté ' +
        'espagnole & tapas. Tu y as déjà aimé 3 lieux, dont A et B.',
    );
  });

  it('explains the city by what it has when none of the main tastes is there', () => {
    const text = explainDestination({
      ...marbella,
      userTastes: [{ ...sport, share: 0.02 }],
      cityTastes: [{ feature: 'theme:gastronomie', label: 'Gastronomie', share: 0.3 }],
      month: null,
      likedNames: [],
    });
    expect(text).toBe(
      'Tes coups de cœur vont surtout vers sport & aventure. Marbella réunit des choses que ' +
        'tu as aimées, côté gastronomie.',
    );
  });

  it('still says something when the swipes say little', () => {
    expect(
      explainDestination({
        city: 'Lyon',
        userTastes: [],
        cityTastes: [],
        tempHighC: null,
        month: null,
        likedNames: [],
      }),
    ).toBe('Les lieux que tu as aimés ressemblent à ce que propose Lyon.');
  });
});
