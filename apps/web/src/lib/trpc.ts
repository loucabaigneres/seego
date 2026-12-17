import { QueryClient } from '@tanstack/react-query';
import { createTRPCClient, httpBatchLink } from '@trpc/client';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
// Only import the AppRouter type from the API package, not the entire router implementation
// So that we avoid bundling unnecessary server-side code into the client bundle.
import type { AppRouter } from '@seego/api/src/trpc/router';
import { env } from '@/config/env';
import { GUEST_ID_HEADER, getOrCreateGuestId } from '@/lib/guest-id';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false, // Disable refetching on window focus
    },
  },
});

export const trpcClient = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: `${env.VITE_API_URL}/trpc`,
      // Lets the API recognise the trips this browser created before signing up.
      headers: () => {
        const guestId = getOrCreateGuestId();
        return guestId ? { [GUEST_ID_HEADER]: guestId } : {};
      },
      fetch: (url, options) => {
        return fetch(url, {
          ...options,
          credentials: 'include', // Indispensable pour Better Auth
        });
      },
    }),
  ],
});

export const trpc = createTRPCOptionsProxy<AppRouter>({
  client: trpcClient,
  queryClient,
});

export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;
