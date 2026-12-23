import {
  destinationLabel,
  toDestination,
  digitsOnly,
  isDirty,
  toForm,
  toggleTransport,
  toInput,
  validateInfos,
} from './tripInfos';

const trip = {
  title: 'Naples',
  country: 'Italie',
  region: null,
  durationDays: 7,
  budgetPerPersonCents: 85_000,
  bestPeriod: 'Mai à juin',
  transports: ['train', 'walk'],
  features: ['vegan'],
  featuresNote: null,
  shortDescription: 'Sept jours sans voiture.',
};
const form = toForm(trip);

describe('toForm and toInput', () => {
  it('gives back what was stored', () => {
    expect(form.budget).toBe('850');
    expect(toInput(form)).toEqual(trip);
  });

  it('keeps no budget apart from a zero budget', () => {
    expect(toInput({ ...form, budget: '' }).budgetPerPersonCents).toBeNull();
    expect(toInput({ ...form, budget: '0' }).budgetPerPersonCents).toBe(0);
  });

  it('ignores options this version does not know', () => {
    expect(toForm({ ...trip, transports: ['rocket', 'bus'] }).transports).toEqual(['bus']);
  });
});

describe('isDirty', () => {
  it('sees a change, not a stray space', () => {
    expect(isDirty({ ...form, title: 'Naples ' }, form)).toBe(false);
    expect(isDirty({ ...form, title: 'Rome' }, form)).toBe(true);
  });

  it('forgets an option removed then picked again', () => {
    const removed = toggleTransport(form.transports, 'train');
    expect(removed).toEqual(['walk']);
    expect(isDirty({ ...form, transports: toggleTransport(removed, 'train') }, form)).toBe(false);
  });
});

describe('validateInfos', () => {
  it('accepts a trip without the optional fields', () => {
    expect(
      validateInfos({
        ...form,
        region: '',
        budget: '',
        bestPeriod: '',
        transports: [],
        features: [],
      }),
    ).toEqual({});
  });

  it('asks for the title, the country and the description', () => {
    const errors = validateInfos({ ...form, title: ' ', country: '', shortDescription: '' });
    expect(Object.keys(errors)).toEqual(['title', 'country', 'shortDescription']);
  });
});

describe('destination', () => {
  it('tells a region or a city from a whole country', () => {
    expect(toDestination({ name: 'Campanie', country: 'Italie' })).toEqual({
      country: 'Italie',
      region: 'Campanie',
    });
    expect(toDestination({ name: 'Italie', country: 'Italie' })).toEqual({
      country: 'Italie',
      region: '',
    });
  });

  it('reads as one label', () => {
    expect(destinationLabel('Italie', 'Campanie')).toBe('Italie · Campanie');
    expect(destinationLabel('Italie', '')).toBe('Italie');
  });
});

it('digitsOnly keeps the digits of a typed amount', () => {
  expect(digitsOnly('1 200 €')).toBe('1200');
});
