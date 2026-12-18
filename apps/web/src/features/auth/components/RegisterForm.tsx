import { LEGAL } from '@/config/legal';
import { track } from '@/lib/analytics';
import { authClient } from '@/lib/auth-client';
import { Link } from '@tanstack/react-router';
import React, { useState } from 'react';
import { useAuthSubmit } from '../hooks/useAuthSubmit';
import { authErrorMessage } from '../lib/errors';
import { SocialSignIn } from './SocialSignIn';
import { AuthCard } from './AuthCard';
import { AuthField } from './AuthField';
import { SubmitButton } from './SubmitButton';
import { VerifyEmailModal } from './VerifyEmailModal';

const PASSWORD_MIN_LENGTH = 8;

export function RegisterForm({ redirect }: { redirect: string | undefined }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showVerify, setShowVerify] = useState(false);
  const { submit, goNext, stopLoading, setError, error, loading } = useAuthSubmit(redirect);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptedTerms) {
      setError('Accepte les CGU pour créer ton compte.');
      return;
    }
    await submit(
      (fetchOptions) => authClient.signUp.email({ name, email, password, fetchOptions }),
      {
        // The account exists but must confirm its e-mail with a code before signing in.
        onSuccess: () => {
          track('signup_completed', { method: 'email' });
          stopLoading();
          setShowVerify(true);
        },
      },
    );
  };

  const handleVerified = async () => {
    const result = await authClient.signIn.email({ email, password });
    if (result.error) {
      setShowVerify(false);
      setError(authErrorMessage(result.error, 'Email confirmé, mais connexion impossible. Connecte-toi.'));
      return;
    }
    goNext();
  };

  return (
    <>
      <AuthCard
        title="Inscription"
        subtitle="Crée un compte pour sauvegarder tes itinéraires."
        error={error}
        footer={
          <>
            Déjà un compte ?{' '}
            <Link
              to="/login"
              search={{ redirect }}
              className="font-bold text-brand hover:underline"
            >
              Se connecter
            </Link>
          </>
        }
      >
        <form onSubmit={handleRegister} className="mt-6 space-y-4">
          <AuthField label="Nom complet" type="text" value={name} onChange={setName} />
          <AuthField label="Email" type="email" value={email} onChange={setEmail} />
          <AuthField
            label="Mot de passe"
            type="password"
            value={password}
            onChange={setPassword}
            minLength={PASSWORD_MIN_LENGTH}
          />
          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-muted">
            <input
              type="checkbox"
              required
              checked={acceptedTerms}
              onChange={(e) => {
                setAcceptedTerms(e.target.checked);
                if (e.target.checked) setError(null);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-brand"
            />
            <span>
              J’accepte les{' '}
              <Link to="/cgu" target="_blank" className="font-bold text-brand hover:underline">
                conditions générales d’utilisation
              </Link>{' '}
              (version du {LEGAL.termsVersion}) et je confirme avoir lu la{' '}
              <Link
                to="/confidentialite"
                target="_blank"
                className="font-bold text-brand hover:underline"
              >
                politique de confidentialité
              </Link>
              .
            </span>
          </label>
          <SubmitButton
            loading={loading}
            label="Créer mon compte"
            loadingLabel="Création en cours…"
          />
        </form>

        <SocialSignIn redirect={redirect} />
      </AuthCard>

      {showVerify && (
        <VerifyEmailModal
          email={email}
          onVerified={handleVerified}
          onClose={() => setShowVerify(false)}
        />
      )}
    </>
  );
}
