import { useSegments } from 'expo-router';
import { useEffect } from 'react';

import { useAuthSession } from '@/hooks/useAuthSession';
import { identifyUser, trackScreen, useConsent } from '@/lib/analytics';
import { screenName } from '@/lib/analytics-rules';

/** Screen views and account identity, for the root layout. Both start once the user accepts. */
export function useAnalytics() {
  const consent = useConsent();
  const { user } = useAuthSession();
  const userId = user?.id;
  const createdAt = user?.createdAt;
  const screen = screenName(useSegments());

  useEffect(() => {
    if (!userId || consent !== 'granted') return;
    identifyUser(userId, {
      created_at: createdAt ? new Date(createdAt).toISOString() : undefined,
    });
  }, [userId, createdAt, consent]);

  useEffect(() => {
    if (consent === 'granted') trackScreen(screen);
  }, [screen, consent]);
}
