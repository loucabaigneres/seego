import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { trpc, type RouterOutputs } from '@/lib/trpc';

import { NO_CONSTRAINTS, toggleConstraint, type Constraints } from '../lib/constraints';

export type StartedSession = RouterOutputs['discovery']['start'];

/**
 * The constraints asked before the swipe, then the server session they start. Going back to the
 * constraints ("Recommencer") keeps the answers, so only what changed needs a tap.
 */
export function useDiscoverySession(tripId: string) {
  const [constraints, setConstraints] = useState<Constraints>(NO_CONSTRAINTS);
  const [session, setSession] = useState<StartedSession | null>(null);
  const start = useMutation(trpc.discovery.start.mutationOptions({ onSuccess: setSession }));

  return {
    constraints,
    toggle: <K extends keyof Constraints>(key: K, value: NonNullable<Constraints[K]>) =>
      setConstraints((current) => toggleConstraint(current, key, value)),
    session,
    start: () => start.mutate({ tripId, constraints }),
    isStarting: start.isPending,
    startFailed: start.isError,
    restart: () => {
      start.reset();
      setSession(null);
    },
  };
}
