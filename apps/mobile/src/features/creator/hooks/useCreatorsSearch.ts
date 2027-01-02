import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { trpc } from '@/lib/trpc';

const DEBOUNCE_MS = 300;
const MIN_LENGTH = 2; // same as the API

/** Searches creators and trips while the traveler types. */
export function useCreatorsSearch() {
  const [query, setQuery] = useState('');
  const [searched, setSearched] = useState('');
  const term = query.trim();
  const isSearching = term.length >= MIN_LENGTH;

  useEffect(() => {
    const timer = setTimeout(() => setSearched(term), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [term]);

  const search = useQuery({
    ...trpc.creators.search.queryOptions({ q: searched }),
    enabled: searched.length >= MIN_LENGTH,
    retry: false, // each attempt counts towards the rate limit
  });
  const isSettled = term === searched;

  return {
    query,
    setQuery,
    isSearching,
    results: isSettled ? search.data : undefined,
    hasFailed: isSettled && search.isError,
    retry: () => void search.refetch(),
  };
}

export type CreatorsSearch = ReturnType<typeof useCreatorsSearch>;
