import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { trpc } from '@/lib/trpc';

/** Pending applications, active creators + audit trail, and the mutations that refresh them. */
export function useCreators() {
  const queryClient = useQueryClient();
  const list = useQuery(trpc.admin.creators.list.queryOptions());
  const applications = useQuery(trpc.admin.creators.applications.queryOptions());
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: trpc.admin.creators.list.queryKey() }),
      queryClient.invalidateQueries({ queryKey: trpc.admin.creators.applications.queryKey() }),
    ]);

  const approve = useMutation(trpc.admin.creators.approve.mutationOptions({ onSuccess: refresh }));
  const reject = useMutation(trpc.admin.creators.reject.mutationOptions({ onSuccess: refresh }));
  const grant = useMutation(trpc.admin.creators.grant.mutationOptions({ onSuccess: refresh }));
  const revoke = useMutation(trpc.admin.creators.revoke.mutationOptions({ onSuccess: refresh }));

  return { list, applications, approve, reject, grant, revoke };
}

type Creators = ReturnType<typeof useCreators>;
export type ApproveMutation = Creators['approve'];
export type RejectMutation = Creators['reject'];
export type GrantCreatorMutation = Creators['grant'];
export type RevokeCreatorMutation = Creators['revoke'];
