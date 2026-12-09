import { describe, expect, it } from 'vitest';

import { cleanConstraints, stayDays } from './session.js';

const none = {
  startDate: null,
  endDate: null,
  durationDays: null,
  budgetEur: null,
  departure: null,
  country: null,
  cityId: null,
};

describe('stayDays', () => {
  it('counts the first and the last day', () => {
    expect(stayDays('2027-05-14', '2027-05-14')).toBe(1);
    expect(stayDays('2027-05-14', '2027-05-17')).toBe(4);
  });

  it('crosses months and summer time', () => {
    expect(stayDays('2027-03-26', '2027-04-02')).toBe(8);
  });
});

describe('cleanConstraints', () => {
  it('reads the month from the departure date', () => {
    expect(cleanConstraints({ ...none, startDate: '2027-05-14' }).month).toBe(5);
    expect(cleanConstraints(none).month).toBeNull();
  });

  it('takes the length of the stay from the dates when both are known', () => {
    const constraints = cleanConstraints({
      ...none,
      startDate: '2027-05-14',
      endDate: '2027-05-16',
      durationDays: 9,
    });
    expect(constraints.durationDays).toBe(3);
  });

  it('keeps the length typed without a return date', () => {
    expect(
      cleanConstraints({ ...none, startDate: '2027-05-14', durationDays: 6 }).durationDays,
    ).toBe(6);
  });

  it('keeps the budget and the departure city', () => {
    const constraints = cleanConstraints({ ...none, budgetEur: 750, departure: 'lyon' });
    expect(constraints).toMatchObject({ budgetEur: 750, departure: 'lyon' });
  });
});
