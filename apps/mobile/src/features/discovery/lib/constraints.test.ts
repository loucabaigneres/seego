import {
  budgetAdvice,
  budgetAdviceMessage,
  EMPTY_FORM,
  formSteps,
  monthName,
  stepErrors,
  toConstraints,
  toTravelers,
  withAge,
  withCountry,
  withStartDate,
  withToggled,
  withTravelerCount,
  type ConstraintsForm,
} from './constraints';

const form = (values: Partial<ConstraintsForm>): ConstraintsForm => ({ ...EMPTY_FORM, ...values });
/** A stay of 14 days, the dates being required. */
const twoWeeks = { startDate: '2027-05-01', endDate: '2027-05-14' };

describe('toConstraints', () => {
  it('asks for both dates', () => {
    expect(toConstraints(EMPTY_FORM).errors).toEqual({
      startDate: 'Choisis ta date de départ.',
      endDate: 'Choisis ta date de retour.',
    });
  });

  it('sends only the dates when nothing else is given', () => {
    expect(toConstraints(form(twoWeeks))).toEqual({
      constraints: {
        startDate: '2027-05-01',
        endDate: '2027-05-14',
        durationDays: 14,
        budgetEur: null,
        departure: null,
        country: null,
        cityId: null,
      },
      errors: {},
    });
  });

  it('reads the budget, spaces allowed', () => {
    const { constraints, errors } = toConstraints(form({ ...twoWeeks, budgetEur: '1 500' }));
    expect(errors).toEqual({});
    expect(constraints.budgetEur).toBe(1500);
  });

  it('rejects a budget out of range', () => {
    expect(toConstraints(form({ budgetEur: '20' })).errors.budgetEur).toBeDefined();
    expect(toConstraints(form({ budgetEur: '12,5' })).errors.budgetEur).toBeDefined();
  });

  it('rejects a return without departure, before it, or too far after it', () => {
    expect(toConstraints(form({ endDate: '2027-05-17' })).errors.startDate).toBeDefined();
    expect(
      toConstraints(form({ startDate: '2027-05-14', endDate: '2027-05-10' })).errors.endDate,
    ).toBeDefined();
    expect(
      toConstraints(form({ startDate: '2027-05-01', endDate: '2027-05-20' })).errors.endDate,
    ).toBeDefined();
  });
});

describe('withStartDate', () => {
  it('keeps a return date that still fits', () => {
    const next = withStartDate(form({ endDate: '2027-05-17' }), '2027-05-14');
    expect(next.endDate).toBe('2027-05-17');
  });

  it('clears a return date before the new departure or too far after it', () => {
    expect(withStartDate(form({ endDate: '2027-05-10' }), '2027-05-14').endDate).toBe('');
    expect(withStartDate(form({ endDate: '2027-06-30' }), '2027-05-14').endDate).toBe('');
  });
});

describe('travelers', () => {
  it('starts with one traveler of 25 at a balanced pace', () => {
    expect(toTravelers(EMPTY_FORM, true)).toEqual({
      travelers: {
        numberOfPeople: 1,
        ages: [25],
        intensity: 'balanced',
        dietaryRestrictions: '',
        medicalConditions: '',
      },
      errors: {},
    });
  });

  it('keeps the ages typed when the count changes, the new ones at 25', () => {
    const three = withTravelerCount(withAge(EMPTY_FORM, 0, '41'), 3);
    expect(three.ages).toEqual(['41', '25', '25']);
    expect(withTravelerCount(three, 2).ages).toEqual(['41', '25']);
    expect(withTravelerCount(three, 0).numberOfPeople).toBe(1);
    expect(withTravelerCount(three, 99).numberOfPeople).toBe(20);
  });

  it('asks for every age, with no upper limit', () => {
    expect(toTravelers(withAge(EMPTY_FORM, 0, ''), true).errors.ages).toBeDefined();
    expect(toTravelers(withAge(EMPTY_FORM, 0, 'abc'), true).errors.ages).toBeDefined();
    expect(toTravelers(withAge(EMPTY_FORM, 0, '112'), true).errors).toEqual({});
    expect(toTravelers(withAge(EMPTY_FORM, 0, '0'), true).errors).toEqual({});
  });

  it('joins diet and health as the trip stores them, for signed-in users only', () => {
    const answered = form({
      ...withToggled(withToggled(EMPTY_FORM, 'dietary', 'vegan'), 'medical', 'asthma'),
      dietaryCustom: ' arachides ',
    });
    expect(toTravelers(answered, true).travelers).toMatchObject({
      dietaryRestrictions: 'vegan, arachides',
      medicalConditions: 'asthma',
    });
    expect(toTravelers(answered, false).travelers).toMatchObject({
      dietaryRestrictions: '',
      medicalConditions: '',
    });
    expect(withToggled(answered, 'dietary', 'vegan').dietary).toEqual([]);
  });
});

describe('steps', () => {
  it('skips diet and health for guests', () => {
    expect(formSteps(true)).toEqual(['trip', 'travelers', 'details']);
    expect(formSteps(false)).toEqual(['trip', 'travelers']);
  });

  it('checks each step on its own answers', () => {
    const noDates = withAge(EMPTY_FORM, 0, '');
    expect(Object.keys(stepErrors(noDates, 'trip'))).toEqual(['startDate', 'endDate']);
    expect(Object.keys(stepErrors(noDates, 'travelers'))).toEqual(['ages']);
    expect(stepErrors(noDates, 'details')).toEqual({});
  });
});

describe('monthName', () => {
  it('names months 1 to 12', () => {
    expect(monthName(1)).toBe('janvier');
    expect(monthName(12)).toBe('décembre');
  });
});

describe('destination', () => {
  it('sends the country and the city picked', () => {
    const picked = { ...withCountry(EMPTY_FORM, 'Italie'), cityId: 8 };
    expect(toConstraints(picked).constraints).toMatchObject({ country: 'Italie', cityId: 8 });
  });

  it('forgets the city when the country changes', () => {
    const picked = { ...withCountry(EMPTY_FORM, 'Italie'), cityId: 8 };
    expect(withCountry(picked, 'Espagne')).toMatchObject({ country: 'Espagne', cityId: null });
  });
});

describe('budgetAdvice', () => {
  const destinations = [
    {
      country: 'Italie',
      cities: [
        { id: 1, name: 'Venise', dailyCostEur: 170 },
        { id: 2, name: 'Naples', dailyCostEur: 100 },
        { id: 3, name: 'Bari', dailyCostEur: null },
      ],
    },
  ];
  const venice = { country: 'Italie', cityId: 1 };

  it('recommends the cost of the stay in the city picked, rounded up to 50 €', () => {
    const advice = budgetAdvice(form({ ...venice, budgetEur: '300', ...twoWeeks }), destinations);
    expect(advice).toEqual({ recommendedEur: 2400, days: 14, cityName: 'Venise' });
    expect(budgetAdviceMessage(advice!)).toBe(
      'Budget déconseillé pour 14 jours à Venise. Le budget recommandé est plutôt de 2\u202f400 € par personne, hors transport.',
    );
  });

  it('takes the cheapest city of a country picked without city', () => {
    const advice = budgetAdvice(
      form({ country: 'Italie', budgetEur: '300', ...twoWeeks }),
      destinations,
    );
    expect(advice).toEqual({ recommendedEur: 1400, days: 14, cityName: null });
  });

  it('says nothing when the budget covers the stay, within the model margin', () => {
    // 170 × 4 = 680 €, and 600 € × 1.15 = 690 €.
    expect(
      budgetAdvice(
        form({ ...venice, budgetEur: '600', startDate: '2027-05-01', endDate: '2027-05-04' }),
        destinations,
      ),
    ).toBeNull();
  });

  it('says nothing without a budget, a length, a destination or a known cost', () => {
    expect(budgetAdvice(form({ ...venice, ...twoWeeks }), destinations)).toBeNull();
    expect(budgetAdvice(form({ ...venice, budgetEur: '300' }), destinations)).toBeNull();
    expect(budgetAdvice(form({ budgetEur: '300', ...twoWeeks }), destinations)).toBeNull();
    expect(
      budgetAdvice(
        form({ country: 'Italie', cityId: 3, budgetEur: '300', ...twoWeeks }),
        destinations,
      ),
    ).toBeNull();
  });
});
