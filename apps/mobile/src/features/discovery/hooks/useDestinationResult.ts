import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { trpc, trpcClient } from '@/lib/trpc';

import { proposedDestinations } from '../lib/recommendation';

/** Cache key of the "Pourquoi {ville}" texts of the result being shown. */
const SUMMARY_KEY = 'discovery-summary';

/** The 3 destinations proposed by the session, the one picked, and the trip created from it. */
export function useDestinationResult(sessionId: string) {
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
      onSuccess: (data) => generate.mutate({ tripId: data.tripId }),
    }),
  );

  return {
    isOpen,
    open: () => {
      // Fresh result and texts for the swipes made since the last opening.
      queryClient.invalidateQueries({ queryKey: trpc.discovery.result.queryKey({ sessionId }) });
      queryClient.removeQueries({ queryKey: [SUMMARY_KEY] });
      setSelectedCityId(null);
      setIsOpen(true);
    },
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
