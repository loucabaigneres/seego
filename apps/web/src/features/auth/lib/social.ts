/** Social sign-in providers offered on the web, with the name shown to the user. */
export const SOCIAL_PROVIDERS = { apple: 'Apple', google: 'Google' } as const;

export type SocialProvider = keyof typeof SOCIAL_PROVIDERS;

/** Message shown on the login page when the API sends the user back after a failed sign-in. */
export function socialErrorMessage(
  error: string | undefined,
  provider: SocialProvider | undefined,
): string | null {
  if (!error) return null;
  const name = provider ? ` avec ${SOCIAL_PROVIDERS[provider]}` : '';
  return `La connexion${name} a échoué. Réessaie, ou connecte-toi avec ton email.`;
}
