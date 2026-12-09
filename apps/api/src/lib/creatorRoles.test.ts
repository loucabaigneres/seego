import { describe, expect, it } from 'vitest';
import type { RoleCandidate } from './adminRoles.js';
import {
  applyRefusal,
  creatorGrantRefusal,
  HANDLE_PATTERN,
  isCreatorRole,
  normalizeHandle,
  roleAfterAdminRevoke,
  roleAfterCreatorGrant,
  roleAfterCreatorRevoke,
} from './creatorRoles.js';

const target: RoleCandidate = {
  id: 'u1',
  email: 'lea@seego.fr',
  emailVerified: true,
  role: 'traveler',
  banned: false,
};
const free = { isActiveCreator: false, handleTaken: false };

describe('normalizeHandle', () => {
  it('trims, lowercases and drops a leading @', () => {
    expect(normalizeHandle(' @Lea.EnRoute ')).toBe('lea.enroute');
  });
});

describe('HANDLE_PATTERN', () => {
  it.each(['lea.enroute', 'a_b.9'])('accepts %s', (handle) => {
    expect(HANDLE_PATTERN.test(handle)).toBe(true);
  });
  it.each(['ab', 'a b', 'a'.repeat(31)])('rejects %s', (handle) => {
    expect(HANDLE_PATTERN.test(handle)).toBe(false);
  });
});

describe('isCreatorRole', () => {
  it('is true for creators and admins only', () => {
    expect(isCreatorRole('creator')).toBe(true);
    expect(isCreatorRole('admin')).toBe(true);
    expect(isCreatorRole('traveler')).toBe(false);
    expect(isCreatorRole(null)).toBe(false);
  });
});

describe('applyRefusal', () => {
  const ok = { isActiveCreator: false, hasPending: false, handleTaken: false };
  it('allows a fresh application', () => {
    expect(applyRefusal(ok)).toBeNull();
  });
  it('refuses creators, pending applications and taken handles', () => {
    expect(applyRefusal({ ...ok, isActiveCreator: true })).toBe('Tu es déjà créateur.');
    expect(applyRefusal({ ...ok, hasPending: true })).toBe('Tu as déjà une candidature en cours.');
    expect(applyRefusal({ ...ok, handleTaken: true })).toBe('Ce handle est déjà pris.');
  });
});

describe('creatorGrantRefusal', () => {
  it('allows a verified, unbanned account with a free handle', () => {
    expect(creatorGrantRefusal(target, free)).toBeNull();
    expect(creatorGrantRefusal(target, { ...free, confirmEmail: ' LEA@seego.fr' })).toBeNull();
  });
  it('refuses with the matching message', () => {
    expect(creatorGrantRefusal(undefined, free)).toBe('Aucun compte ne correspond.');
    expect(creatorGrantRefusal(target, { ...free, confirmEmail: 'other@seego.fr' })).toBe(
      "L'e-mail de confirmation ne correspond pas au compte sélectionné.",
    );
    expect(creatorGrantRefusal(target, { ...free, isActiveCreator: true })).toBe(
      'Ce compte est déjà créateur.',
    );
    expect(creatorGrantRefusal({ ...target, emailVerified: false }, free)).toBe(
      "Ce compte n'a pas encore vérifié son e-mail.",
    );
    expect(creatorGrantRefusal({ ...target, banned: true }, free)).toBe('Ce compte est banni.');
    expect(creatorGrantRefusal(target, { ...free, handleTaken: true })).toBe(
      'Ce handle est déjà pris.',
    );
  });
});

describe('role transitions', () => {
  it('keeps admins admin when granting or revoking the creator role', () => {
    expect(roleAfterCreatorGrant('admin')).toBe('admin');
    expect(roleAfterCreatorGrant('traveler')).toBe('creator');
    expect(roleAfterCreatorRevoke('admin')).toBe('admin');
    expect(roleAfterCreatorRevoke('creator')).toBe('traveler');
  });
  it('leaves an admin who is also a creator a creator when the admin role goes', () => {
    expect(roleAfterAdminRevoke(true)).toBe('creator');
    expect(roleAfterAdminRevoke(false)).toBe('traveler');
  });
});
