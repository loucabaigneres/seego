import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useAuthSession } from '@/hooks/useAuthSession';
import { track } from '@/lib/analytics';
import { useGuestId } from '@/lib/guest-id';
import { trpc, type RouterOutputs } from '@/lib/trpc';

import {
  EMPTY_FORM,
  formSteps,
  stepErrors,
  toConstraints,
  toTravelers,
  type ConstraintsErrors,
  type ConstraintsForm,
} from '../lib/constraints';

export type StartedSession = RouterOutputs['discovery']['start'];

/**
 * The constraints asked before the swipe, then the server session they start. Going back to the
 * constraints ("Recommencer") keeps the answers, so only what changed needs a tap.
 * Without `initialTripId`, the trip comes from the quiz, or is created at start when a country
 * was picked (no quiz then).
 */
export function useDiscoverySession(initialTripId?: string) {
  const guestId = useGuestId();
  const [tripId, setTripId] = useState(initialTripId);
  const [form, setForm] = useState<ConstraintsForm>(EMPTY_FORM);
  // Guests are not asked for health or diet: their form has one step less.
  const { isSignedIn } = useAuthSession();
  const steps = formSteps(isSignedIn);
  const [stepIndex, setStepIndex] = useState(0);
  const formStepIndex = Math.min(stepIndex, steps.length - 1);
  /** Shown once the user tried to start. */
  const [errors, setErrors] = useState<ConstraintsErrors>({});
  const [session, setSession] = useState<StartedSession | null>(null);
  const createTrip = useMutation(trpc.onboarding.startDirectTrip.mutationOptions());
  const start = useMutation(
    trpc.discovery.start.mutationOptions({
      onSuccess: (data, { constraints }) => {
        track('discovery_session_started', {
          has_month: constraints.startDate !== null,
          has_duration: constraints.durationDays !== null,
          has_budget: constraints.budgetEur !== null,
        });
        setSession(data);
      },
    }),
  );
  // The countries and cities that can be picked in the constraints form.
  const pickable = useQuery(trpc.discovery.destinations.queryOptions());

  /** Checks every answer: false when one is wrong, its step shown again with its errors. */
  const checkForm = () => {
    const wrongIndex = steps.findIndex((step) => Object.keys(stepErrors(form, step)).length > 0);
    if (wrongIndex === -1) {
      setErrors({});
      return true;
    }
    setStepIndex(wrongIndex);
    setErrors(stepErrors(form, steps[wrongIndex]));
    return false;
  };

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
    formStep: {
      key: steps[formStepIndex],
      index: formStepIndex,
      count: steps.length,
      isLast: formStepIndex === steps.length - 1,
    },
    /** The next step of the form, once the answers of this one are right. */
    nextFormStep: () => {
      const stepErrorsFound = stepErrors(form, steps[formStepIndex]);
      setErrors(stepErrorsFound);
      if (Object.keys(stepErrorsFound).length === 0) setStepIndex(formStepIndex + 1);
    },
    previousFormStep: () => {
      setErrors({});
      setStepIndex(Math.max(formStepIndex - 1, 0));
    },
    /** No country picked: the swipe finds the destination, the quiz gives it a head start. */
    needsQuiz: form.country === null,
    checkForm,
    /**
     * Starts the session with the answers, on `forTripId` (the trip the quiz just made) or the
     * trip already known; without either, a trip is created first.
     */
    start: (forTripId?: string) => {
      if (!checkForm()) return;
      const { constraints } = toConstraints(form);
      const { travelers } = toTravelers(form, isSignedIn);
      const id = forTripId ?? tripId;
      if (id) {
        setTripId(id);
        start.mutate({ tripId: id, constraints, travelers });
        return;
      }
      createTrip.mutate(
        { guestId },
        {
          onSuccess: (data) => {
            setTripId(data.tripId);
            start.mutate({ tripId: data.tripId, constraints, travelers });
          },
        },
      );
    },
    isStarting: createTrip.isPending || start.isPending,
    startFailed: start.isError || createTrip.isError,
    restart: () => {
      createTrip.reset();
      start.reset();
      setSession(null);
      // Back to the first step: the destination is what a new session usually changes.
      setStepIndex(0);
    },
  };
}
