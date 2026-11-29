import {
  groupCardState,
  inviteStatus,
  inviteUrl,
  joinErrorMessage,
  parseInviteCode,
} from './invite';

describe('inviteUrl', () => {
  it('points to the web join page', () => {
    expect(inviteUrl('https://seego.app/', 'ABCD2345')).toBe('https://seego.app/join/ABCD2345');
  });
});

describe('inviteStatus', () => {
  const now = new Date('2026-11-17T12:00:00Z');

  it('counts the hours left, rounded up', () => {
    expect(inviteStatus('2026-11-17T17:30:00Z', now)).toEqual({ expired: false, hoursLeft: 6 });
  });

  it('is expired past the date, or without one', () => {
    expect(inviteStatus('2026-11-17T11:00:00Z', now)).toEqual({ expired: true, hoursLeft: 0 });
    expect(inviteStatus(null, now).expired).toBe(true);
  });
});

describe('parseInviteCode', () => {
  it('upper-cases a typed code and drops its spaces', () => {
    expect(parseInviteCode(' abcd 2345 ')).toBe('ABCD2345');
  });

  it('takes the code out of a pasted link', () => {
    expect(parseInviteCode('Rejoins-moi : https://seego.app/join/abcd2345?x=1')).toBe('ABCD2345');
    expect(parseInviteCode('seego://join/ABCD2345')).toBe('ABCD2345');
  });

  it('gives nothing for an empty input', () => {
    expect(parseInviteCode('   ')).toBeNull();
  });
});

describe('groupCardState', () => {
  const solo = { isGroup: false, isOwner: true };
  const group = { isGroup: true, isOwner: false };

  it('offers the owner to invite friends', () => {
    expect(groupCardState(solo, true)).toBe('invite');
  });

  it('hides the offer on someone else’s trip', () => {
    expect(groupCardState({ ...solo, isOwner: false }, true)).toBe('hidden');
  });

  it('asks a guest to sign in', () => {
    expect(groupCardState(solo, false)).toBe('sign-in');
    expect(groupCardState(group, false)).toBe('sign-in');
  });

  it('shows the group to any signed-in viewer', () => {
    expect(groupCardState(group, true)).toBe('active');
  });
});

describe('joinErrorMessage', () => {
  it('tells an unknown code from an expired one', () => {
    expect(joinErrorMessage('NOT_FOUND')).toMatch(/aucun voyage/);
    expect(joinErrorMessage('BAD_REQUEST')).toMatch(/expiré/);
    expect(joinErrorMessage(undefined)).toMatch(/Réessaie/);
  });
});
