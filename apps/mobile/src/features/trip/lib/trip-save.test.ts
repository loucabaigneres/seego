import { tripSaveState } from './trip-save';

describe('tripSaveState', () => {
  it('asks a guest to sign in', () => {
    expect(tripSaveState({ status: 'finalized', isOwner: true }, false)).toBe('sign-in');
  });

  it('offers to save a trip that is not finalized yet', () => {
    expect(tripSaveState({ status: 'draft', isOwner: true }, true)).toBe('save');
  });

  it('offers to save a trip finalized while the user was a guest', () => {
    // Before `claimGuestTrips` moves it, a trip made as a guest is not yet the account's.
    expect(tripSaveState({ status: 'finalized', isOwner: false }, true)).toBe('save');
  });

  it('offers nothing on a group trip hosted by someone else', () => {
    const groupTrip = { status: 'draft', isOwner: false, isGroup: true };
    expect(tripSaveState(groupTrip, true)).toBe('hidden');
    expect(tripSaveState(groupTrip, false)).toBe('hidden');
    expect(tripSaveState({ ...groupTrip, isOwner: true }, true)).toBe('save');
  });

  it('shows a finalized trip of the user as saved', () => {
    expect(tripSaveState({ status: 'finalized', isOwner: true }, true)).toBe('saved');
  });
});
