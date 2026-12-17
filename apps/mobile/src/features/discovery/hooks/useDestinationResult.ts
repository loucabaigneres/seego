import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { track } from '@/lib/analytics';
import { trpc, trpcClient } from '@/lib/trpc';

import { proposedDestinations } from '../lib/recommendation';
import type { SwipeCounts } from './useSwipeDeck';

/** Cache key of the "Pourquoi {ville}" texts of the result being shown. */
const SUMMARY_KEY = 'discovery-summary';

/**
 * The 3 destinations proposed by the session, the one picked, and the trip created from it.
 * `counts` and `confidence` only feed the audience measurement.
 */
export function useDestinationResult(sessionId: string, counts: SwipeCounts, confidence: number) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedCityId, setSelectedCityId] = useState<number | null>(null);

  const query = useQuery({
    ...trpc.discovery.result.queryOptions({ sessionId }),
    enabled: isOpen,
  });
  const destinations = proposedDestinations(query.data);
  // The first city is selected until the user picks another one.
  const selected =
    destinations.find((destination) => destination.cityId === selectedCityId) ??
    destinations.at(0) ??
    null;
  // "Pourquoi {ville}" is written by the AI on first opening (1 to 3 s), then kept by the API.
  // A mutation (it calls the AI and writes), cached here once per opening, never refetched.
  const summaryQuery = useQuery({
    queryKey: [SUMMARY_KEY, sessionId, selected?.cityId],
    queryFn: () =>
      trpcClient.discovery.summary.mutate({ sessionId, cityId: selected?.cityId ?? 0 }),
    enabled: isOpen && !!selected && selected.summary === null,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  // Everything the itinerary needs was asked before the swipe: it is built right away.
  const generate = useMutation(
    trpc.discovery.generateItinerary.mutationOptions({
      onSuccess: (data) => {
        queryClient.invalidateQueries({ queryKey: trpc.user.getTrips.queryKey() });
        queryClient.invalidateQueries({
          queryKey: trpc.discovery.getTrip.queryKey({ tripId: data.tripId }),
        });
        router.push({ pathname: '/trip/[tripId]', params: { tripId: data.tripId } });
      },
    }),
  );
  const save = useMutation(
    trpc.discovery.saveDestination.mutationOptions({
      onSuccess: (data) => {
        const rank = destinations.findIndex((d) => d.cityId === selected?.cityId) + 1;
        track('discovery_trip_saved', { ...counts, rank });
        generate.mutate({ tripId: data.tripId });
      },
    }),
  );

  /** Shows the result, with the swipes made since the last opening taken into account. */
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: trpc.discovery.result.queryKey({ sessionId }) });
    queryClient.removeQueries({ queryKey: [SUMMARY_KEY] });
    setSelectedCityId(null);
    setIsOpen(true);
  };

  const show = (trigger: 'goal' | 'manual', current: SwipeCounts) => {
    track('discovery_result_viewed', {
      ...current,
      trigger,
      confidence: Math.round(confidence * 100) / 100,
    });
    refresh();
  };

  return {
    isOpen,
    /** Opened by the user, from the header or the end of the deck. */
    open: () => show('manual', counts),
    /** Opened by itself once the model is sure; `current` includes the last swipe. */
    openOnGoal: (current: SwipeCounts) => show('goal', current),
    refresh,
    close: () => setIsOpen(false),
    result: query.data,
    destinations,
    selected,
    select: setSelectedCityId,
    /** "Pourquoi {ville}": null while the AI writes it. */
    summary: {
      text: selected?.summary ?? summaryQuery.data?.text ?? null,
      hasFailed: summaryQuery.isError,
      retry: () => summaryQuery.refetch(),
    },
    isLoading: query.isPending,
    hasFailed: query.isError,
    retry: () => query.refetch(),
    save: () => {
      if (selected) save.mutate({ sessionId, cityId: selected.cityId });
    },
    isSaving: save.isPending || generate.isPending,
    saveFailed: save.isError || generate.isError,
  };
}
