import { monthName, NO_CONSTRAINTS, toggleConstraint, upcomingMonths } from './constraints';

describe('upcomingMonths', () => {
  it('lists the next 12 months, with the year once it changes', () => {
    const months = upcomingMonths(new Date(2026, 10, 15));
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ value: 11, label: 'Novembre' });
    expect(months[2]).toEqual({ value: 1, label: 'Janvier 2027' });
  });
});

describe('monthName', () => {
  it('names months 1 to 12', () => {
    expect(monthName(1)).toBe('janvier');
    expect(monthName(12)).toBe('décembre');
  });
});

describe('toggleConstraint', () => {
  it('selects an option, then clears it', () => {
    const picked = toggleConstraint(NO_CONSTRAINTS, 'month', 7);
    expect(picked.month).toBe(7);
    expect(toggleConstraint(picked, 'month', 7).month).toBeNull();
  });

  it('replaces another option', () => {
    const picked = toggleConstraint(NO_CONSTRAINTS, 'budgetEur', 600);
    expect(toggleConstraint(picked, 'budgetEur', 1000).budgetEur).toBe(1000);
  });
});
