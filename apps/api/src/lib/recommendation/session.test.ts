import { describe, expect, it } from 'vitest';

import { cleanConstraints, stayDays, tripPrefill, type TravelersInput } from './session.js';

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

describe('tripPrefill', () => {
  const noConstraints = { startDate: null, durationDays: null, budgetEur: null };
  const travelers: TravelersInput = {
    numberOfPeople: 2,
    ages: [31, 29],
    intensity: 'intense',
    dietaryRestrictions: 'vegan, allergie aux arachides',
    medicalConditions: 'asthma',
  };

  it('sets the dates and the budget level typed before the swipe', () => {
    expect(
      tripPrefill({ startDate: '2027-05-03', durationDays: 7, budgetEur: 700 }, undefined, true),
    ).toEqual({ startDate: '2027-05-03', durationDays: 7, averagePrice: 'mid' });
  });

  it('sets the travelers, their pace and their health answers', () => {
    expect(tripPrefill(noConstraints, travelers, true)).toEqual({
      numberOfPeople: 2,
      ages: [31, 29],
      intensity: 'intense',
      dietaryRestrictions: 'vegan, allergie aux arachides',
      medicalConditions: 'asthma',
    });
  });

  it('clears the health answers of a guest instead of keeping them', () => {
    const prefill = tripPrefill(noConstraints, travelers, false);
    expect(prefill.dietaryRestrictions).toBeNull();
    expect(prefill.medicalConditions).toBeNull();
    expect(prefill.numberOfPeople).toBe(2);
  });

  it('stores nothing to say as null', () => {
    const prefill = tripPrefill(
      noConstraints,
      { ...travelers, dietaryRestrictions: '', medicalConditions: '' },
      true,
    );
    expect(prefill.dietaryRestrictions).toBeNull();
    expect(prefill.medicalConditions).toBeNull();
  });
});
