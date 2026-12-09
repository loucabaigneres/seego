/**
 * Pure rules for the 'creator' role, kept apart from the tRPC procedures so they can be
 * unit-tested (same approach as `adminRoles.ts`). A creator stays a traveler; an admin also
 * has the creator rights. Refusals return the French message to show, or null.
 */
import { normalizeEmail, type RoleCandidate } from './adminRoles.js';

export const HANDLE_PATTERN = /^[a-z0-9._]{3,30}$/;

export const normalizeHandle = (raw: string) => raw.trim().replace(/^@/, '').toLowerCase();

export const isCreatorRole = (role: string | null | undefined) =>
  role === 'creator' || role === 'admin';

export function applyRefusal(opts: {
  isActiveCreator: boolean;
  hasPending: boolean;
  handleTaken: boolean;
}): string | null {
  if (opts.isActiveCreator) return 'Tu es déjà créateur.';
  if (opts.hasPending) return 'Tu as déjà une candidature en cours.';
  if (opts.handleTaken) return 'Ce handle est déjà pris.';
  return null;
}

/** Approval of an application (no `confirmEmail`) or direct grant by an admin. */
export function creatorGrantRefusal(
  target: RoleCandidate | undefined,
  opts: { confirmEmail?: string; isActiveCreator: boolean; handleTaken: boolean },
): string | null {
  if (!target) return 'Aucun compte ne correspond.';
  if (
    opts.confirmEmail !== undefined &&
    normalizeEmail(opts.confirmEmail) !== normalizeEmail(target.email)
  ) {
    return "L'e-mail de confirmation ne correspond pas au compte sélectionné.";
  }
  if (opts.isActiveCreator) return 'Ce compte est déjà créateur.';
  if (!target.emailVerified) return "Ce compte n'a pas encore vérifié son e-mail.";
  if (target.banned) return 'Ce compte est banni.';
  if (opts.handleTaken) return 'Ce handle est déjà pris.';
  return null;
}

export const roleAfterCreatorGrant = (role: string | null): 'admin' | 'creator' =>
  role === 'admin' ? 'admin' : 'creator';

export const roleAfterCreatorRevoke = (role: string | null): 'admin' | 'traveler' =>
  role === 'admin' ? 'admin' : 'traveler';

/** An admin who also has an active creator profile stays a creator. */
export const roleAfterAdminRevoke = (hasActiveProfile: boolean): 'creator' | 'traveler' =>
  hasActiveProfile ? 'creator' : 'traveler';
