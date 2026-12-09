import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { trpc, type RouterOutputs } from '@/lib/trpc';

import {
  EMPTY_FORM,
  toConstraints,
  type ConstraintsErrors,
  type ConstraintsForm,
} from '../lib/constraints';

export type StartedSession = RouterOutputs['discovery']['start'];

/**
 * The constraints asked before the swipe, then the server session they start. Going back to the
 * constraints ("Recommencer") keeps the answers, so only what changed needs a tap.
 */
export function useDiscoverySession(tripId: string) {
  const [form, setForm] = useState<ConstraintsForm>(EMPTY_FORM);
  /** Shown once the user tried to start. */
  const [errors, setErrors] = useState<ConstraintsErrors>({});
  const [session, setSession] = useState<StartedSession | null>(null);
  const start = useMutation(trpc.discovery.start.mutationOptions({ onSuccess: setSession }));

  return {
    form,
    setForm,
    errors,
    session,
    start: () => {
      const checked = toConstraints(form);
      setErrors(checked.errors);
      if (Object.keys(checked.errors).length === 0) {
        start.mutate({ tripId, constraints: checked.constraints });
      }
    },
    isStarting: start.isPending,
    startFailed: start.isError,
    restart: () => {
      start.reset();
      setSession(null);
    },
  };
}
