interface AuthError {
  code?: string;
  message?: string;
  status?: number;
}

// Better Auth answers in English: its error codes are mapped to French copy (same as mobile).
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'Email ou mot de passe incorrect.',
  INVALID_EMAIL: 'Cet email ne semble pas valide.',
  INVALID_PASSWORD: 'Mot de passe incorrect.',
  USER_ALREADY_EXISTS: 'Un compte existe déjà avec cet email. Connecte-toi plutôt.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    'Un compte existe déjà avec cet email. Connecte-toi plutôt.',
  PASSWORD_TOO_SHORT: 'Ton mot de passe est trop court.',
  PASSWORD_TOO_LONG: 'Ton mot de passe est trop long.',
  INVALID_TOKEN: 'Ce lien est invalide ou a expiré. Demande un nouveau lien.',
  INVALID_OTP: 'Code invalide.',
  OTP_EXPIRED: 'Code expiré.',
  TOO_MANY_ATTEMPTS: 'Trop de tentatives. Demande un nouveau code.',
};

const FALLBACK = 'Une erreur est survenue. Réessaie dans un instant.';
const TOO_MANY_REQUESTS = 'Trop de tentatives. Patiente une minute avant de réessayer.';

/** French message for a Better Auth error; `fallback` when its code is unknown. */
export function authErrorMessage(error: AuthError | null | undefined, fallback = FALLBACK): string {
  if (error?.status === 429) return TOO_MANY_REQUESTS;
  return (error?.code && MESSAGES[error.code]) || fallback;
}
