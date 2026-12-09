import {
  EMPTY_FORM,
  monthName,
  withCountry,
  shownDuration,
  toConstraints,
  withStartDate,
  type ConstraintsForm,
} from './constraints';

const form = (values: Partial<ConstraintsForm>): ConstraintsForm => ({ ...EMPTY_FORM, ...values });

describe('toConstraints', () => {
  it('sends nothing for an empty form', () => {
    expect(toConstraints(EMPTY_FORM)).toEqual({
      constraints: {
        startDate: null,
        endDate: null,
        durationDays: null,
        budgetEur: null,
        departure: null,
        country: null,
        cityId: null,
      },
      errors: {},
    });
  });

  it('counts the stay from the dates when both are given', () => {
    const { constraints, errors } = toConstraints(
      form({ startDate: '2027-05-14', endDate: '2027-05-17', durationDays: '9' }),
    );
    expect(errors).toEqual({});
    expect(constraints).toMatchObject({
      startDate: '2027-05-14',
      endDate: '2027-05-17',
      durationDays: 4,
    });
  });

  it('reads the typed length and budget, spaces allowed', () => {
    const { constraints, errors } = toConstraints(
      form({ durationDays: ' 6 ', budgetEur: '1 500', departure: 'lyon' }),
    );
    expect(errors).toEqual({});
    expect(constraints).toMatchObject({ durationDays: 6, budgetEur: 1500, departure: 'lyon' });
  });

  it('rejects a length or a budget out of range', () => {
    expect(toConstraints(form({ durationDays: '0' })).errors.durationDays).toBeDefined();
    expect(toConstraints(form({ durationDays: '15' })).errors.durationDays).toBeDefined();
    expect(toConstraints(form({ durationDays: 'deux' })).errors.durationDays).toBeDefined();
    expect(toConstraints(form({ budgetEur: '20' })).errors.budgetEur).toBeDefined();
    expect(toConstraints(form({ budgetEur: '12,5' })).errors.budgetEur).toBeDefined();
  });

  it('rejects a return without departure, before it, or too far after it', () => {
    expect(toConstraints(form({ endDate: '2027-05-17' })).errors.endDate).toBeDefined();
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

describe('shownDuration', () => {
  it('shows the length counted from the dates, else the one typed', () => {
    expect(shownDuration(form({ startDate: '2027-05-14', endDate: '2027-05-15' }))).toBe('2');
    expect(shownDuration(form({ startDate: '2027-05-14', durationDays: '5' }))).toBe('5');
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
