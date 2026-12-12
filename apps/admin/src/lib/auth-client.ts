import { adminClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { env } from '@/config/env';

export const authClient = createAuthClient({
  baseURL: env.VITE_API_URL,
  // Envoie le cookie de session sur les requêtes cross-origin (front et API sur des domaines différents)
  fetchOptions: { credentials: 'include' },
  plugins: [adminClient()],
});

export const { signIn, signOut, useSession } = authClient;

/** Better Auth stocke plusieurs rôles séparés par des virgules (`'admin,creator'`). */
export const hasRole = (role: string | null | undefined, name: string) =>
  (role ?? '').split(',').includes(name);

/** Seul ce rôle (plugin admin de Better Auth) ouvre le back-office. */
export const ADMIN_ROLE = 'admin';

/** Session courante si l'utilisateur est un administrateur, sinon null. */
export async function getAdminSession() {
  const { data } = await authClient.getSession();
  return hasRole(data?.user.role, ADMIN_ROLE) ? data : null;
}
