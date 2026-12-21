import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { trpc } from '@/lib/trpc';

/** The catalog kept in memory by the API, and the mutation that reads it again. */
export function useCatalog() {
  const queryClient = useQueryClient();
  const status = useQuery(trpc.admin.catalog.status.queryOptions());
  const refresh = useMutation(
    trpc.admin.catalog.refresh.mutationOptions({
      onSuccess: (data) => queryClient.setQueryData(trpc.admin.catalog.status.queryKey(), data),
    }),
  );

  return { status, refresh };
}
