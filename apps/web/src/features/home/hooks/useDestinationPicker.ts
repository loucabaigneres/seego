import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useGuestId } from '@/hooks/useGuestId';
import { track } from '@/lib/analytics';
import { trpc } from '@/lib/trpc';

/**
 * "J'ai une destination en tête": a country, and a city of it if the user knows. Creates an empty
 * trip, then opens the swipe on that country or city only.
 */
export function useDestinationPicker() {
  const navigate = useNavigate();
  const guestId = useGuestId();
  const [country, setCountry] = useState('');
  const [cityId, setCityId] = useState<number | null>(null);

  const destinations = useQuery(trpc.discovery.destinations.queryOptions());
  const countries = destinations.data ?? [];
  const cities = countries.find((entry) => entry.country === country)?.cities ?? [];

  const startTrip = useMutation(
    trpc.onboarding.startDirectTrip.mutationOptions({
      onSuccess: (data) => {
        navigate({
          to: '/discovery',
          search: { tripId: data.tripId, country, ...(cityId !== null ? { cityId } : {}) },
        });
      },
    }),
  );

  return {
    countries,
    cities,
    country,
    cityId,
    selectCountry: (next: string) => {
      setCountry(next);
      // The city belonged to the previous country.
      setCityId(null);
    },
    selectCity: setCityId,
    isLoading: destinations.isPending,
    hasFailed: destinations.isError,
    retry: () => destinations.refetch(),
    start: () => {
      if (!country) return;
      track('trip_start_clicked', {
        mode: 'destination',
        source: 'hero',
        has_city: cityId !== null,
      });
      startTrip.mutate({ guestId });
    },
    isStarting: startTrip.isPending,
    startFailed: startTrip.isError,
  };
}
