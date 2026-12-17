import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useReducer } from 'react';

import { useAuthSession } from '@/hooks/useAuthSession';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { track } from '@/lib/analytics';
import { trpc } from '@/lib/trpc';

import {
  currentStep,
  GUEST_TRIP_CONFIG_STEPS,
  initialTripConfigState,
  isLastStep,
  toSubmitInput,
  TRIP_CONFIG_STEPS,
  tripConfigProgress,
  tripConfigReducer,
} from '../lib/trip-config';

/** The 3-step form (2 for guests) of a trip from the swipe flow, then its itinerary generation. */
export function useTripConfig(tripId: string) {
  const queryClient = useQueryClient();
  const [state, dispatch] = useReducer(tripConfigReducer, initialTripConfigState);
  const session = useAuthSession();
  const steps = session.isSignedIn ? TRIP_CONFIG_STEPS : GUEST_TRIP_CONFIG_STEPS;
  const lastStep = isLastStep(state, steps);

  // The swipe flow fills in the destination, and the dates and budget typed before the swipe.
  const configuration = useQuery(trpc.getTripConfiguration.queryOptions({ tripId }));
  const destination = configuration.data?.destination ?? null;

  useEffect(() => {
    if (configuration.data) dispatch({ type: 'prefill', trip: configuration.data });
  }, [configuration.data]);

  const onFailure = (error: { message: string }) =>
    track('trip_configuration_failed', { message: error.message });

  const generation = useMutation(
    trpc.discovery.generateItinerary.mutationOptions({
      onError: onFailure,
      onSuccess: (data) => {
        queryClient.invalidateQueries({ queryKey: trpc.user.getTrips.queryKey() });
        queryClient.invalidateQueries({
          queryKey: trpc.discovery.getTrip.queryKey({ tripId: data.tripId }),
        });
        // Push, not replace: going back reopens the form to adjust it and generate again.
        router.push({ pathname: '/trip/[tripId]', params: { tripId: data.tripId } });
      },
    }),
  );

  const submission = useMutation(
    trpc.submitTripConfiguration.mutationOptions({
      onError: onFailure,
      onSuccess: (data, input) =>
        generation.mutate(
          { tripId: data.tripId },
          {
            // Once the itinerary exists, as on the web.
            onSuccess: () =>
              track('trip_configured', {
                duration_days: input.durationDays,
                travelers: input.ages.length,
                is_new_trip: false,
              }),
          },
        ),
    }),
  );

  const isSubmitting = submission.isPending || generation.isPending;
  const isFirstStep = state.stepIndex === 0;

  const goBack = () => {
    if (isSubmitting) return;
    if (isFirstStep) router.back();
    else dispatch({ type: 'back' });
  };

  // Android's back button walks the steps backwards, and waits while the trip is generated.
  useHardwareBack(() => {
    if (isSubmitting) return true;
    if (isFirstStep) return false;
    dispatch({ type: 'back' });
    return true;
  });

  const goForward = () => {
    if (!lastStep) {
      dispatch({ type: 'next' });
      return;
    }
    const input = destination && toSubmitInput(state.values, { tripId, destination });
    if (!input) return;
    generation.reset();
    submission.mutate(input);
  };

  return {
    destination,
    // Waits for the session: it sets the number of steps.
    isLoading: configuration.isPending || session.isPending,
    loadFailed: configuration.isError,
    retryLoad: () => configuration.refetch(),
    step: {
      key: currentStep(state, steps),
      current: state.stepIndex + 1,
      total: steps.length,
      // Fills up to 100 % while the itinerary is generated, like the onboarding quiz.
      progress: isSubmitting ? 1 : tripConfigProgress(state, steps),
    },
    values: state.values,
    errors: state.errors,
    /** Euros per person typed before the swipe: the budget level is not asked again. */
    knownBudgetEur: configuration.data?.budgetEur ?? null,
    dispatch,
    isLastStep: lastStep,
    goBack,
    goForward,
    isSubmitting,
    hasFailed: submission.isError || generation.isError,
  };
}

export type TripConfig = ReturnType<typeof useTripConfig>;
