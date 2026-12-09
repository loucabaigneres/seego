import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { trpc, type RouterOutputs } from '@/lib/trpc';

import {
  EMPTY_FORM,
  scopeLabelOf,
  toConstraints,
  type DestinationScope,
  type ConstraintsErrors,
  type ConstraintsForm,
} from '../lib/constraints';

export type StartedSession = RouterOutputs['discovery']['start'];

/**
 * The constraints asked before the swipe, then the server session they start. Going back to the
 * constraints ("Recommencer") keeps the answers, so only what changed needs a tap.
 */
export function useDiscoverySession(tripId: string, scope: DestinationScope) {
  const [form, setForm] = useState<ConstraintsForm>(EMPTY_FORM);
  /** Shown once the user tried to start. */
  const [errors, setErrors] = useState<ConstraintsErrors>({});
  const [session, setSession] = useState<StartedSession | null>(null);
  const start = useMutation(trpc.discovery.start.mutationOptions({ onSuccess: setSession }));
  // Names of the country or city picked on the home page, for the constraints screen.
  const pickable = useQuery({
    ...trpc.discovery.destinations.queryOptions(),
    enabled: scope.country !== null,
  });

  return {
    form,
    setForm,
    errors,
    scopeLabel: scopeLabelOf(pickable.data, scope),
    session,
    start: () => {
      const checked = toConstraints(form);
      setErrors(checked.errors);
      if (Object.keys(checked.errors).length === 0) {
        start.mutate({ tripId, constraints: { ...checked.constraints, ...scope } });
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
