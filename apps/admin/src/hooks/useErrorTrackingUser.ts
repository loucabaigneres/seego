import { authClient } from '@/lib/auth-client';
import { setErrorTrackingUser } from '@/lib/error-tracking';
import { useEffect } from 'react';

/** Tags Sentry errors with the signed-in user's id (never e-mail or name). */
export function useErrorTrackingUser() {
  const { data: session } = authClient.useSession();
  const userId = session?.user.id;

  useEffect(() => {
    setErrorTrackingUser(userId);
  }, [userId]);
}
