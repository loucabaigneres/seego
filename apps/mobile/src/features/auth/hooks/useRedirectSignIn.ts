import { useState } from 'react';
import { Platform } from 'react-native';

import { track } from '@/lib/analytics';
import { authClient } from '@/lib/auth-client';

import { authCallbackURL } from '../lib/callback-url';
import { authErrorMessage } from '../lib/errors';
import { finishSignIn } from '../lib/navigation';

const CALLBACK_PATH = '/profile';

/**
 * Sign-in through the browser (redirect flow), no native SDK: Google everywhere, Apple on Android
 * (iOS has the native sheet, see `useAppleSignIn`).
 * Native opens an auth session and resolves once it closes; web leaves the page for the provider.
 */
export function useRedirectSignIn(provider: 'apple' | 'google') {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = async () => {
    if (isPending) return;
    setIsPending(true);
    setError(null);

    const isWeb = Platform.OS === 'web';
    try {
      const callbackURL = authCallbackURL(
        CALLBACK_PATH,
        Platform.OS,
        isWeb ? window.location.origin : undefined,
      );
      const result = await authClient.signIn.social({ provider, callbackURL });
      if (result.error) {
        setError(authErrorMessage(result.error));
        setIsPending(false);
        return;
      }
      // The browser is on its way to the provider: stay in the loading state until the page unloads.
      if (isWeb) return;

      // The plugin does not report a cancelled session: the stored session tells.
      const { data: session } = await authClient.getSession();
      setIsPending(false);
      if (!session?.user) return;
      track('login_completed', { method: provider });
      await finishSignIn();
    } catch {
      setError(authErrorMessage(null));
      setIsPending(false);
    }
  };

  return { signIn, isPending, error };
}
