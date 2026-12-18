import { track } from '@/lib/analytics';
import { authClient } from '@/lib/auth-client';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { SOCIAL_PROVIDERS, type SocialProvider } from '../lib/social';

/** Apple's logo, white on the black button as its guidelines require. */
function AppleLogo() {
  return (
    <svg viewBox="0 0 17 20" width="16" height="19" aria-hidden fill="currentColor">
      <path d="M14.2 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9C3.7 4.8 2 5.8 1.1 7.4c-1.9 3.3-.5 8.1 1.3 10.8.9 1.3 1.9 2.7 3.3 2.7 1.3-.1 1.8-.9 3.4-.9 1.6 0 2 .9 3.4.8 1.4 0 2.3-1.3 3.2-2.6 1-1.5 1.4-2.9 1.4-3-.1 0-2.8-1.1-2.9-4.6zM11.6 3c.7-.9 1.2-2.1 1.1-3.3-1 0-2.3.7-3 1.6-.7.8-1.3 2-1.1 3.2 1.1.1 2.3-.6 3-1.5z" />
    </svg>
  );
}

/** Google's four-colour "G", as its branding guidelines require: never recolour it. */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/**
 * Where Better Auth sends the browser back: absolute, or the API resolves it against its own URL.
 * Only on this site: a path that resolves elsewhere (`/\other.com`) falls back to the home page,
 * since the API trusts appleid.apple.com and would follow it.
 */
const toWebURL = (path: string) => {
  const home = window.location.origin;
  try {
    const url = new URL(path, home);
    if (url.origin === home) return url.toString();
  } catch {
    // Not a URL: home page below.
  }
  return new URL('/', home).toString();
};

/**
 * "Continue with Apple / Google" (redirect flow): the browser goes to the provider, which comes
 * back to the API; the API sets the session cookie and returns here. Signs in and signs up alike,
 * and reaches the same account as the mobile app.
 */
export function SocialSignIn({ redirect }: { redirect: string | undefined }) {
  const [pending, setPending] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const signInWith = async (provider: SocialProvider) => {
    track('social_login_clicked', { method: provider });
    setPending(provider);
    setError(null);
    // The API adds its own `error` param when the sign-in fails.
    const errorSearch = new URLSearchParams({ provider });
    if (redirect) errorSearch.set('redirect', redirect);

    const fail = () => {
      setError(
        `Connexion avec ${SOCIAL_PROVIDERS[provider]} indisponible pour le moment. Réessaie plus tard.`,
      );
      setPending(null);
    };
    try {
      const result = await authClient.signIn.social({
        provider,
        callbackURL: toWebURL(redirect ?? '/'),
        errorCallbackURL: toWebURL(`/login?${errorSearch.toString()}`),
      });
      // On success the page is already leaving for the provider: keep the loading state.
      if (result.error) fail();
    } catch {
      fail();
    }
  };

  const buttonClass =
    'flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold active:scale-95 disabled:opacity-50 transition cursor-pointer';

  return (
    <div className="mt-6 space-y-4">
      <div className="flex items-center gap-3" aria-hidden>
        <div className="h-px flex-1 bg-brand/15" />
        <span className="text-xs text-ink-muted">ou</span>
        <div className="h-px flex-1 bg-brand/15" />
      </div>

      <div className="space-y-3">
        {/* Black and white on purpose, not a palette slip: Apple's guidelines require a black, white
            or outlined button with the Apple logo. Keep these colours (see CLAUDE.md, colours). */}
        <button
          type="button"
          onClick={() => signInWith('apple')}
          disabled={pending !== null}
          aria-busy={pending === 'apple'}
          className={`${buttonClass} bg-black text-white hover:bg-black/85`}
        >
          <AppleLogo />
          {pending === 'apple' ? 'Redirection vers Apple…' : 'Continuer avec Apple'}
        </button>

        <button
          type="button"
          onClick={() => signInWith('google')}
          disabled={pending !== null}
          aria-busy={pending === 'google'}
          className={`${buttonClass} border border-brand text-brand hover:bg-brand/5`}
        >
          <GoogleLogo />
          {pending === 'google' ? 'Redirection vers Google…' : 'Continuer avec Google'}
        </button>
      </div>

      {/* Both create the account on the first sign-in: no checkbox there, so say it here. */}
      <p className="text-center text-xs text-ink-muted">
        En continuant avec Apple ou Google, tu acceptes nos{' '}
        <Link to="/cgu" className="font-bold text-brand hover:underline">
          CGU
        </Link>{' '}
        et notre{' '}
        <Link to="/confidentialite" className="font-bold text-brand hover:underline">
          politique de confidentialité
        </Link>
        .
      </p>

      {error && (
        <p role="alert" className="text-center text-xs font-semibold text-brand">
          {error}
        </p>
      )}
    </div>
  );
}
