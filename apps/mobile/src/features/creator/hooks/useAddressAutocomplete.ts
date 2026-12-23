import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { trpc, type RouterInputs, type RouterOutputs } from '@/lib/trpc';

export type AddressSuggestion = RouterOutputs['geo']['autocomplete'][number];
type Scope = RouterInputs['geo']['autocomplete']['scope'];
export type AddressSearchStatus = 'idle' | 'loading' | 'error' | 'empty' | 'results';

const DEBOUNCE_MS = 300;
const MIN_LENGTH = 3; // same as the API

/**
 * Address suggestions while the creator types. The screen showing them must credit
 * « © les contributeurs d’OpenStreetMap ».
 */
export function useAddressAutocomplete(scope: Scope = 'address') {
  const [query, setQueryText] = useState('');
  const [searched, setSearched] = useState('');
  const term = query.trim();
  const isLongEnough = term.length >= MIN_LENGTH;

  useEffect(() => {
    if (!isLongEnough) return;
    const timer = setTimeout(() => setSearched(term), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [term, isLongEnough]);

  const setQuery = (text: string) => {
    setQueryText(text);
    // Forget the last search at once, so a new one does not start with its suggestions.
    if (text.trim().length < MIN_LENGTH) setSearched('');
  };

  const search = useQuery({
    ...trpc.geo.autocomplete.queryOptions({ q: searched, scope }),
    enabled: searched !== '',
    staleTime: 5 * 60_000,
    retry: false, // each attempt counts towards the rate limit
    // Keeps the list on screen while a word is being completed or corrected, not for another search.
    placeholderData: (previous, previousQuery) => {
      // tRPC types the input of a query key as unknown.
      const last = (previousQuery?.queryKey[1]?.input as { q: string } | undefined)?.q;
      return last && (searched.startsWith(last) || last.startsWith(searched))
        ? previous
        : undefined;
    },
  });

  const suggestions: AddressSuggestion[] = (searched && search.data) || [];
  const isSettled = term === searched && !search.isFetching;

  let status: AddressSearchStatus = 'loading';
  if (!isLongEnough) status = 'idle';
  else if (isSettled && search.isError) status = 'error';
  else if (suggestions.length > 0) status = 'results';
  // Not just `isSettled`: offline, the search is paused without an answer.
  else if (isSettled && search.isSuccess) status = 'empty';

  return {
    query,
    setQuery,
    suggestions,
    status,
    /** From the API, in French (rate limit, search unavailable); null unless `status` is `error`. */
    errorMessage: status === 'error' ? (search.error?.message ?? null) : null,
    retry: () => void search.refetch(),
  };
}
