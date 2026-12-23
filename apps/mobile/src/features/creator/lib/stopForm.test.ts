import {
  changeType,
  durationOptions,
  emptyStop,
  formatStopDuration,
  isStopDirty,
  pickAddress,
  removeLink,
  toggleStopFeature,
  toStopForm,
  toStopInput,
  validateStop,
  type TripStop,
} from './stopForm';

const stop: TripStop = {
  id: 's1',
  dayNumber: 2,
  type: 'restaurant',
  name: 'Sorbillo',
  location: {
    address: 'Via dei Tribunali 32',
    city: 'Naples',
    country: 'Italie',
    lat: 40.8,
    lng: 14.2,
  },
  startTime: '13:00',
  durationMin: 60,
  priceCents: 1000,
  tip: 'Arrive tôt.',
  features: ['vegan'],
  photoMediaId: null,
  isCatalogue: false,
  links: [{ url: 'https://sorbillo.it', type: 'website', isAffiliate: false }],
};
const form = toStopForm(stop);

it('gives back what was stored', () => {
  expect(stop).toMatchObject(toStopInput(form)!);
  expect(toStopInput(form)).toHaveProperty('links', stop.links);
});

it('asks for a type, an address and a name', () => {
  expect(Object.keys(validateStop(emptyStop(1)))).toEqual(['type', 'location', 'name']);
  expect(toStopInput(emptyStop(1))).toBeNull();
  expect(validateStop(form)).toEqual({});
});

it('does not ask for the address of a catalogue place, unless its link is removed', () => {
  const catalogue = { ...form, isCatalogue: true, location: null };
  expect(validateStop(catalogue)).toEqual({});
  const freed = { ...catalogue, ...removeLink(catalogue, 'https://sorbillo.it') };
  expect(freed.links).toEqual([]);
  expect(validateStop(freed)).toHaveProperty('location');
});

it('keeps only the features of the new type', () => {
  expect(changeType(form, 'hotel').features).toEqual([]);
  const hotel = {
    ...form,
    type: 'hotel' as const,
    features: ['pets_allowed' as const, 'parking' as const],
  };
  expect(changeType(hotel, 'other').features).toEqual(['pets_allowed']);
});

it('is not dirty after picking a feature back', () => {
  const both = { ...form, features: toggleStopFeature(form, 'halal') };
  const without = { ...both, features: toggleStopFeature(both, 'vegan') };
  const back = { ...without, features: toggleStopFeature(without, 'vegan') };
  expect(isStopDirty(back, both)).toBe(false);
});

it('suggests the name found without replacing one already typed', () => {
  const found = {
    id: 'N1',
    name: 'Sorbillo',
    address: '',
    city: null,
    state: null,
    country: 'Italie',
    lat: 1,
    lng: 2,
  };
  expect(pickAddress(emptyStop(1), found)).toMatchObject({
    name: 'Sorbillo',
    location: { address: 'Sorbillo' },
  });
  expect(pickAddress({ ...form, name: 'Chez Gino' }, found).name).toBe('Chez Gino');
});

it('writes durations and keeps an unusual one in the list', () => {
  expect([45, 60, 90, 125].map(formatStopDuration)).toEqual(['45 min', '1 h', '1 h 30', '2 h 05']);
  expect(durationOptions(125).map((o) => o.value)).toContain(125);
});
