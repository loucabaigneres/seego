import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { trpc } from '@/lib/trpc';

/** Data of the weekly newsletter: Top 5 of the week and figure ideas. */
export function useWeekData() {
  return useQuery(trpc.admin.newsletter.weekData.queryOptions());
}

/** Newsletter polls with their results, and the create / close mutations. */
export function usePolls() {
  const queryClient = useQueryClient();
  const query = useQuery(trpc.admin.newsletter.polls.queryOptions());
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: trpc.admin.newsletter.polls.queryKey() });
  const createPoll = useMutation(
    trpc.admin.newsletter.createPoll.mutationOptions({ onSuccess: invalidate }),
  );
  const closePoll = useMutation(
    trpc.admin.newsletter.closePoll.mutationOptions({ onSuccess: invalidate }),
  );
  return { query, createPoll, closePoll };
}

export function useLeaderboard() {
  return useQuery(trpc.admin.newsletter.leaderboard.queryOptions());
}

/** Creates an edition from a model ("Nouvelle newsletter"). */
export function useCreateEdition() {
  const queryClient = useQueryClient();
  return useMutation(
    trpc.admin.newsletter.prepareEdition.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: trpc.admin.email.templates.queryKey() }),
    }),
  );
}

/** One edition in the editor: its fields, and the preview / save / test / send mutations. */
export function useEdition(templateId: string) {
  const queryClient = useQueryClient();
  const query = useQuery({
    ...trpc.admin.newsletter.edition.queryOptions({ templateId }),
    // The form keeps unsaved edits: only a save refreshes it.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.admin.newsletter.edition.queryKey({ templateId }),
      }),
      queryClient.invalidateQueries({ queryKey: trpc.admin.email.templates.queryKey() }),
    ]);

  const preview = useMutation(trpc.admin.newsletter.previewEdition.mutationOptions());
  const save = useMutation(
    trpc.admin.newsletter.saveEdition.mutationOptions({ onSuccess: refresh }),
  );
  const test = useMutation(
    trpc.admin.newsletter.testEdition.mutationOptions({ onSuccess: refresh }),
  );
  const send = useMutation(
    trpc.admin.newsletter.sendEdition.mutationOptions({
      onSuccess: () =>
        Promise.all([
          refresh(),
          queryClient.invalidateQueries({ queryKey: trpc.admin.email.broadcasts.queryKey() }),
        ]),
    }),
  );
  const schedule = useMutation(
    trpc.admin.newsletter.scheduleEdition.mutationOptions({
      onSuccess: () =>
        Promise.all([
          refresh(),
          queryClient.invalidateQueries({ queryKey: trpc.admin.email.broadcasts.queryKey() }),
        ]),
    }),
  );
  return { query, preview, save, test, send, schedule };
}

export type ScheduleMutation = ReturnType<typeof useEdition>['schedule'];

/** Cancels a scheduled newsletter; its edition goes back to the drafts. */
export function useCancelSchedule() {
  const queryClient = useQueryClient();
  return useMutation(
    trpc.admin.email.cancelBroadcast.mutationOptions({
      onSuccess: () =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: trpc.admin.newsletter.edition.queryKey() }),
          queryClient.invalidateQueries({ queryKey: trpc.admin.email.templates.queryKey() }),
          queryClient.invalidateQueries({ queryKey: trpc.admin.email.broadcasts.queryKey() }),
        ]),
    }),
  );
}

/** Deletes a draft of the "À envoyer" folder. */
export function useRemoveEdition() {
  const queryClient = useQueryClient();
  return useMutation(
    trpc.admin.newsletter.removeEdition.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: trpc.admin.email.templates.queryKey() }),
    }),
  );
}
