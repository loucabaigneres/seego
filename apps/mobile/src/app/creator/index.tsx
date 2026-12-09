import { Redirect, router } from 'expo-router';

import { CreatorSpace } from '@/features/creator/components/CreatorSpace';
import { useCreatorStatus } from '@/features/creator/hooks/useCreatorStatus';
import { useAuthSession } from '@/hooks/useAuthSession';
import { ErrorState, IconButton, LoadingState, Screen } from '@/ui';
import { ArrowLeftIcon } from '@/ui/icons';

export default function CreatorSpaceScreen() {
  const session = useAuthSession();
  const { status, data, retry } = useCreatorStatus({ enabled: session.isSignedIn });

  if (!session.isPending && !session.isSignedIn) return <Redirect href="/profile" />;
  if (status === 'none' || status === 'pending' || status === 'rejected') {
    return <Redirect href="/profile" />;
  }

  return (
    <Screen scroll contentClassName="gap-6">
      <IconButton
        label="Retour"
        icon={ArrowLeftIcon}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
        className="-ml-2.5"
      />
      {status === 'error' ? (
        <ErrorState onRetry={retry} />
      ) : status === 'creator' && data?.profile ? (
        <CreatorSpace profile={data.profile} image={session.user?.image} />
      ) : (
        <LoadingState />
      )}
    </Screen>
  );
}
