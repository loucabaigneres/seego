import { dayLabel, orderStops, resizeDays } from './itinerary';
import type { TripDay } from './stopForm';

const day = (dayNumber: number, ...ids: string[]) =>
  ({ dayNumber, title: null, isFree: false, stops: ids.map((id) => ({ id })) }) as TripDay;

it('adds empty days and drops the last ones', () => {
  expect(resizeDays([day(1, 'a')], 2)).toEqual([day(1, 'a'), day(2)]);
  expect(resizeDays([day(1, 'a'), day(2)], 1)).toEqual([day(1, 'a')]);
});

it('orders the stops of one day only', () => {
  expect(orderStops([day(1, 'a', 'b'), day(2, 'c')], 1, ['b', 'a'])).toEqual([
    day(1, 'b', 'a'),
    day(2, 'c'),
  ]);
});

it('names a day', () => {
  expect(dayLabel({ dayNumber: 2, title: 'Pompéi' })).toBe('Jour 2 · Pompéi');
  expect(dayLabel({ dayNumber: 2, title: null })).toBe('Jour 2');
});
