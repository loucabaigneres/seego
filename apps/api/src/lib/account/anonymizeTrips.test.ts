import { schema } from '@seego/database';
import { describe, expect, it } from 'vitest';
import { recordingDb } from '../../test/recordingDb.js';
import {
  anonymizeExpiredTrips,
  anonymizeTrips,
  CUSTOM_ACTIVITY_TITLE,
  retentionCutoff,
} from './anonymizeTrips.js';

const { activity, generatedDocument, trip, tripDay, tripMembers, userOnboarding } = schema;

describe('retentionCutoff', () => {
  it('is 24 months before now', () => {
    expect(retentionCutoff(new Date(Date.UTC(2028, 11, 17))).toISOString()).toBe(
      '2026-12-17T00:00:00.000Z',
    );
  });
});

describe('anonymizeTrips', () => {
  const run = async () => {
    const { tx, writes } = recordingDb([[{ id: 'day-1' }]]);
    await anonymizeTrips(tx, ['t1']);
    return writes;
  };

  it('erases what points to a person and marks the trip as anonymised', async () => {
    const writes = await run();
    const tripUpdate = writes.find((w) => w.op === 'update' && w.table === trip);
    expect(tripUpdate?.values).toMatchObject({
      title: null,
      ages: null,
      inviteCode: null,
      dietaryRestrictions: null,
      medicalConditions: null,
      anonymizedAt: expect.any(Date),
    });
    // A fresh random owner, never the previous one.
    expect(tripUpdate?.values).toHaveProperty('userId');
  });

  it('never touches what is kept for statistics', async () => {
    const writes = await run();
    const tripUpdate = writes.find((w) => w.op === 'update' && w.table === trip);
    for (const kept of [
      'destination',
      'durationDays',
      'intensity',
      'numberOfPeople',
      'interests',
    ]) {
      expect(tripUpdate?.values).not.toHaveProperty(kept);
    }
    expect(writes.some((w) => w.op === 'delete' && w.table === trip)).toBe(false);
  });

  it('drops free text, members, documents and the author of the quiz answers', async () => {
    const writes = await run();
    const update = (table: unknown) => writes.find((w) => w.op === 'update' && w.table === table);
    expect(update(tripDay)?.values).toMatchObject({ summary: null });
    expect(update(activity)?.values).toMatchObject({
      title: CUSTOM_ACTIVITY_TITLE,
      description: null,
      locationName: null,
      coordinates: null,
    });
    expect(update(userOnboarding)?.values).toEqual({ userId: null });
    const deleted = writes.filter((w) => w.op === 'delete').map((w) => w.table);
    expect(deleted).toEqual(expect.arrayContaining([tripMembers, generatedDocument]));
  });

  it('does nothing without trips', async () => {
    const { tx, writes } = recordingDb([]);
    await anonymizeTrips(tx, []);
    expect(writes).toEqual([]);
  });
});

describe('anonymizeExpiredTrips', () => {
  it('anonymises the due trips and reports how many', async () => {
    const { db, writes } = recordingDb([[{ id: 't1' }, { id: 't2' }], []]);
    await expect(anonymizeExpiredTrips(db)).resolves.toBe(2);
    expect(writes.some((w) => w.op === 'update' && w.table === trip)).toBe(true);
  });

  it('writes nothing when no trip is due', async () => {
    const { db, writes } = recordingDb([[]]);
    await expect(anonymizeExpiredTrips(db)).resolves.toBe(0);
    expect(writes).toEqual([]);
  });
});
