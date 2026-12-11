import {
  currentStep,
  GUEST_TRIP_CONFIG_STEPS,
  initialTripConfigState,
  isLastStep,
  toSubmitInput,
  tripConfigProgress,
  tripConfigReducer,
  type TripConfigAction,
  type TripConfigState,
} from './trip-config';

const reduce = (state: TripConfigState, ...actions: TripConfigAction[]) =>
  actions.reduce(tripConfigReducer, state);

const withDate = reduce(
  initialTripConfigState,
  { type: 'set', field: 'startDate', value: '2026-11-03' },
  { type: 'set', field: 'endDate', value: '2026-11-09' },
);

describe('tripConfigReducer', () => {
  it('resizes the ages with the number of travellers, keeping those already typed', () => {
    const three = reduce(
      initialTripConfigState,
      { type: 'setAge', index: 0, value: '41' },
      { type: 'setTravelers', count: 3 },
    );
    expect(three.values.ages).toEqual(['41', '25', '25']);

    const backToOne = reduce(three, { type: 'setTravelers', count: 1 });
    expect(backToOne.values).toMatchObject({ numberOfPeople: 1, ages: ['41'] });
  });

  it('toggles a constraint on and off', () => {
    const on = reduce(initialTripConfigState, { type: 'toggle', list: 'dietary', id: 'vegan' });
    expect(on.values.dietary).toEqual(['vegan']);
    expect(reduce(on, { type: 'toggle', list: 'dietary', id: 'vegan' }).values.dietary).toEqual([]);
  });

  it('stays on the first step and shows the errors while it is incomplete', () => {
    const blocked = reduce(
      initialTripConfigState,
      { type: 'setAge', index: 0, value: '' },
      { type: 'next' },
    );
    expect(blocked.stepIndex).toBe(0);
    expect(blocked.errors.startDate).toBe('Choisis ta date de départ.');
    expect(blocked.errors.endDate).toBe('Choisis ta date de retour.');
    expect(blocked.errors.ages).toBe('Indique l’âge de chaque voyageur.');
  });

  it('clears a field error once the field changes', () => {
    const blocked = reduce(initialTripConfigState, { type: 'next' });
    const fixed = reduce(blocked, { type: 'set', field: 'startDate', value: '2026-11-03' });
    expect(fixed.errors.startDate).toBeUndefined();
  });

  it('accepts any age typed, with no upper limit, and asks for a missing one', () => {
    const blocked = reduce(withDate, { type: 'setAge', index: 0, value: '' }, { type: 'next' });
    expect(blocked.stepIndex).toBe(0);
    expect(blocked.errors.ages).toBeDefined();

    const oldest = reduce(withDate, { type: 'setAge', index: 0, value: '112' }, { type: 'next' });
    expect(oldest.errors.ages).toBeUndefined();
  });

  it('rejects a return before the departure or more than 30 days after it', () => {
    const before = reduce(
      withDate,
      { type: 'set', field: 'endDate', value: '2026-11-02' },
      { type: 'next' },
    );
    expect(before.stepIndex).toBe(0);
    expect(before.errors.endDate).toBe('Le retour doit être après le départ.');

    const tooLong = reduce(
      withDate,
      { type: 'set', field: 'endDate', value: '2026-12-03' },
      { type: 'next' },
    );
    expect(tooLong.errors.endDate).toBe('Un voyage dure 30 jours maximum.');

    const longest = reduce(
      withDate,
      { type: 'set', field: 'endDate', value: '2026-12-02' },
      { type: 'next' },
    );
    expect(longest.stepIndex).toBe(1);
  });

  it('clears the return date when the new departure leaves it out of range', () => {
    const later = reduce(withDate, { type: 'set', field: 'startDate', value: '2026-11-05' });
    expect(later.values.endDate).toBe('2026-11-09');

    const afterReturn = reduce(withDate, { type: 'set', field: 'startDate', value: '2026-11-10' });
    expect(afterReturn.values.endDate).toBeNull();

    const tooEarly = reduce(withDate, { type: 'set', field: 'startDate', value: '2026-10-01' });
    expect(tooEarly.values.endDate).toBeNull();
  });

  it('reports progress, counting only the steps completed', () => {
    expect(tripConfigProgress(initialTripConfigState)).toBe(0);
    expect(tripConfigProgress({ ...initialTripConfigState, stepIndex: 2 })).toBeCloseTo(2 / 3);
  });

  it('ends guests on the style step, without the health and dietary questions', () => {
    const onStyle = reduce(withDate, { type: 'next' });
    expect(currentStep(onStyle, GUEST_TRIP_CONFIG_STEPS)).toBe('style');
    expect(isLastStep(onStyle, GUEST_TRIP_CONFIG_STEPS)).toBe(true);
    expect(isLastStep(onStyle)).toBe(false);
    expect(tripConfigProgress(onStyle, GUEST_TRIP_CONFIG_STEPS)).toBe(1 / 2);
  });

  it('walks forward and back between the bounds', () => {
    expect(reduce(initialTripConfigState, { type: 'back' }).stepIndex).toBe(0);
    const last = reduce(withDate, { type: 'next' }, { type: 'next' }, { type: 'next' });
    expect(last.stepIndex).toBe(2);
    expect(reduce(last, { type: 'back' }).stepIndex).toBe(1);
  });
});

describe('toSubmitInput', () => {
  const trip = { tripId: 'trip-1', destination: 'Lisbonne' };

  it('returns null while the form is incomplete', () => {
    expect(toSubmitInput(initialTripConfigState.values, trip)).toBeNull();
  });

  it('builds the API input: numeric ages and comma-separated constraints', () => {
    const state = reduce(
      withDate,
      { type: 'setTravelers', count: 2 },
      { type: 'setAge', index: 1, value: ' 8 ' },
      { type: 'toggle', list: 'dietary', id: 'vegetarian' },
      { type: 'toggle', list: 'dietary', id: 'halal' },
      { type: 'set', field: 'dietaryCustom', value: ' Allergie aux arachides ' },
      { type: 'set', field: 'medicalCustom', value: '   ' },
    );

    expect(toSubmitInput(state.values, trip)).toEqual({
      tripId: 'trip-1',
      destination: 'Lisbonne',
      startDate: '2026-11-03',
      durationDays: 7,
      numberOfPeople: 2,
      ages: [25, 8],
      intensity: 'balanced',
      averagePrice: 'mid',
      dietaryRestrictions: 'vegetarian, halal, Allergie aux arachides',
      medicalConditions: '',
    });
  });
});

describe('prefill', () => {
  const trip = { startDate: '2027-05-14', durationDays: 4, averagePrice: 'premium' };

  it('fills the dates and the budget typed before the swipe', () => {
    const { values } = reduce(initialTripConfigState, { type: 'prefill', trip });
    expect(values).toMatchObject({
      startDate: '2027-05-14',
      endDate: '2027-05-17',
      averagePrice: 'premium',
    });
  });

  it('only fills once, never over the answers given since', () => {
    const state = reduce(
      initialTripConfigState,
      { type: 'prefill', trip },
      { type: 'set', field: 'averagePrice', value: 'budget' },
      { type: 'prefill', trip },
    );
    expect(state.values.averagePrice).toBe('budget');
  });

  it('leaves the fields the trip does not know', () => {
    const { values } = reduce(initialTripConfigState, {
      type: 'prefill',
      trip: { startDate: null, durationDays: 4, averagePrice: null },
    });
    expect(values).toMatchObject({ startDate: null, endDate: null, averagePrice: 'mid' });
  });
});
