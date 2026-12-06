import { useEffect } from 'react';

import { useAuthSession } from '@/hooks/useAuthSession';
import { setErrorTrackingUser } from '@/lib/error-tracking';

/** Tags Sentry errors with the signed-in user's id (never e-mail or name). */
export function useErrorTrackingUser() {
  const { user } = useAuthSession();
  const userId = user?.id;

  useEffect(() => {
    setErrorTrackingUser(userId);
  }, [userId]);
}
