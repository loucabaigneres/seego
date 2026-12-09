import { useMutation, useQuery } from '@tanstack/react-query';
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
  // The countries and cities that can be picked in the constraints form.
  const pickable = useQuery(trpc.discovery.destinations.queryOptions());

  return {
    form,
    setForm,
    errors,
    destinations: {
      data: pickable.data ?? [],
      isLoading: pickable.isPending,
      hasFailed: pickable.isError,
      retry: () => pickable.refetch(),
    },
    /** The user picked the city: "Pas cette ville" makes no sense. The form is fixed while swiping. */
    isCityPicked: form.cityId !== null,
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
