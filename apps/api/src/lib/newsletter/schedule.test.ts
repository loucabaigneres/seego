import { describe, expect, it } from 'vitest';
import { pendingSchedule, scheduleIssue } from './schedule.js';

const now = new Date('2026-12-12T17:00:00Z');

describe('pendingSchedule', () => {
  it('reads the date of a broadcast waiting to go, in the format Resend returns', () => {
    const broadcast = { status: 'queued', scheduled_at: '2026-12-17 17:00:00.000000+00' };
    expect(pendingSchedule(broadcast, now)).toBe('2026-12-17T17:00:00.000Z');
  });

  it('ignores drafts, sent broadcasts, past dates and immediate sends', () => {
    const future = '2026-12-17T17:00:00Z';
    expect(pendingSchedule({ status: 'draft', scheduled_at: future }, now)).toBeNull();
    expect(pendingSchedule({ status: 'sent', scheduled_at: future }, now)).toBeNull();
    expect(
      pendingSchedule({ status: 'queued', scheduled_at: '2026-12-12T16:59:00Z' }, now),
    ).toBeNull();
    expect(pendingSchedule({ status: 'queued', scheduled_at: null }, now)).toBeNull();
  });
});

describe('scheduleIssue', () => {
  it('accepts dates between 5 minutes and 30 days ahead', () => {
    expect(scheduleIssue(new Date('2026-12-17T17:00:00Z'), now)).toBeNull();
    expect(scheduleIssue(new Date('2026-12-12T17:01:00Z'), now)).toContain('5 minutes');
    expect(scheduleIssue(new Date('2026-12-10T17:00:00Z'), now)).toContain('5 minutes');
    expect(scheduleIssue(new Date('2027-02-01T17:00:00Z'), now)).toContain('30 prochains jours');
  });
});
