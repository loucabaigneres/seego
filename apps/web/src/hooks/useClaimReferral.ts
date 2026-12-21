import { track } from '@/lib/analytics';
import { authClient } from '@/lib/auth-client';
import { clearReferralCode, pendingReferralCode } from '@/lib/referral';
import { trpc } from '@/lib/trpc';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

/**
 * Once signed in, credits the waitlist member whose referral link brought this visitor.
 * The API only counts recent accounts, once; the code is dropped whatever the answer.
 */
export function useClaimReferral() {
  const { data: session } = authClient.useSession();
  const userId = session?.user.id;
  // Avoids a second claim for the same user (StrictMode, session refetches)
  const claimedFor = useRef<string | null>(null);

  const { mutate } = useMutation(
    trpc.referral.claim.mutationOptions({
      onSuccess: ({ result }) => {
        clearReferralCode();
        if (result === 'counted') track('referral_claimed');
      },
    }),
  );

  useEffect(() => {
    if (!userId || claimedFor.current === userId) return;
    const code = pendingReferralCode();
    if (!code) return;

    claimedFor.current = userId;
    mutate({ code });
  }, [userId, mutate]);
}
