import { parseConsent, screenName, serializeConsent } from './analytics-rules';

const NOW = Date.UTC(2026, 11, 12);
const DAY_MS = 24 * 60 * 60 * 1000;

describe('parseConsent', () => {
  it('reads back the stored answer', () => {
    expect(parseConsent(serializeConsent('granted', NOW), NOW + DAY_MS)).toBe('granted');
    expect(parseConsent(serializeConsent('denied', NOW), NOW + DAY_MS)).toBe('denied');
  });

  it('asks again after 6 months', () => {
    expect(parseConsent(serializeConsent('granted', NOW), NOW + 183 * DAY_MS)).toBeNull();
  });

  it('never treats a missing or broken value as an answer', () => {
    expect(parseConsent(null, NOW)).toBeNull();
    expect(parseConsent('granted', NOW)).toBeNull();
    expect(parseConsent('null', NOW)).toBeNull();
    expect(parseConsent('{"choice":"yes","at":1}', NOW)).toBeNull();
    expect(parseConsent('{"choice":"granted"}', NOW)).toBeNull();
  });
});

describe('screenName', () => {
  it('names the route, without groups', () => {
    expect(screenName(['(tabs)'])).toBe('/');
    expect(screenName(['(tabs)', 'trips'])).toBe('/trips');
    expect(screenName(['auth', 'sign-in'])).toBe('/auth/sign-in');
  });

  it('keeps the pattern of dynamic routes', () => {
    expect(screenName(['trip', '[tripId]', 'participants'])).toBe('/trip/[tripId]/participants');
  });
});
