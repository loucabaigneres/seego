import { hasRole } from '@/lib/auth-client';
import type { Candidate } from '@/lib/candidate';
import type { RouterOutputs } from '@/lib/trpc';

export type CreatorApplication = RouterOutputs['admin']['creators']['applications'][number];
export type Creator = RouterOutputs['admin']['creators']['list']['creators'][number];

/** Same rules as the API (`creatorGrantRefusal`); the API re-checks the creator profile. */
export function creatorGrantBlockingReason(candidate: Candidate) {
  if (hasRole(candidate.role, 'creator')) return 'Ce compte est déjà créateur.';
  if (!candidate.emailVerified) {
    return 'Ce compte n’a pas encore vérifié son e-mail : demande à la personne de le faire depuis l’app.';
  }
  if (candidate.banned) return 'Ce compte est banni.';
  return null;
}

/** Social links of an application, in a stable order. */
export function socialLinkList(links: CreatorApplication['socialLinks']) {
  return (
    [
      ['Instagram', links.instagram],
      ['TikTok', links.tiktok],
      ['YouTube', links.youtube],
    ] as const
  ).flatMap(([label, url]) => (url ? [{ label, url }] : []));
}

// Same rule as the API (`apps/api/src/lib/creatorRoles.ts`), checked before sending so the
// admin gets the French message instead of a raw validation error.
const HANDLE_PATTERN = /^[a-z0-9._]{3,30}$/;

/** Error to show under a handle field, or null when it is valid (or still empty). */
export function handleError(raw: string) {
  const handle = raw.trim().replace(/^@/, '').toLowerCase();
  if (handle === '' || HANDLE_PATTERN.test(handle)) return null;
  return 'Handle invalide : 3 à 30 caractères, lettres, chiffres, point ou tiret bas.';
}
