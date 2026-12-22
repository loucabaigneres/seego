import { QueryClient } from '@tanstack/react-query';
import { createTRPCClient, httpBatchLink, type TRPCLink } from '@trpc/client';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import { tap } from '@trpc/server/observable';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
// Type-only import: no server code ends up in the app bundle.
import type { AppRouter } from '@seego/api/src/trpc/router';
import { Platform } from 'react-native';

import { API_URL } from '@/env';

import { checkUpdateRequired, getAppVersionHeaders } from './app-update';
import { getAuthHeaders } from './auth-client';
import { GUEST_ID_HEADER, getOrCreateGuestId } from './guest-id';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Opt-in per query: refetching on resume would, for instance, reshuffle the swipe deck.
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

/** Sees every API error, whatever the screen does with it, to catch the refusal of an outdated app. */
const updateRequiredLink: TRPCLink<AppRouter> =
  () =>
  ({ op, next }) =>
    next(op).pipe(tap({ error: (error) => checkUpdateRequired(error.data) }));

export const trpcClient = createTRPCClient<AppRouter>({
  links: [
    updateRequiredLink,
    httpBatchLink({
      url: `${API_URL}/trpc`,
      // The guest id lets the API recognise the trips this device created before signing up.
      headers: async () => ({
        ...(await getAuthHeaders()),
        ...getAppVersionHeaders(),
        [GUEST_ID_HEADER]: await getOrCreateGuestId(),
      }),
      // Native sends the session cookie by hand (see `getAuthHeaders`); `omit` avoids a clash.
      fetch: (url, options) =>
        fetch(url, { ...options, credentials: Platform.OS === 'web' ? 'include' : 'omit' }),
    }),
  ],
});

export const trpc = createTRPCOptionsProxy<AppRouter>({
  client: trpcClient,
  queryClient,
});

export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;
