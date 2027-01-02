import { EmptyState, ErrorState, LoadingState, Screen } from '@/ui';
import { VideoCameraIcon } from '@/ui/icons';

import { BackButton, goBackToCreators } from './BackButton';

/** A public page without its content: loading, failed, or gone. */
export function PublicPageState({
  goneTitle,
  isError,
  isGone,
  retry,
}: {
  goneTitle: string;
  isError: boolean;
  isGone: boolean;
  retry: () => void;
}) {
  return (
    <Screen>
      <BackButton className="-ml-2.5" />
      {isGone ? (
        <EmptyState
          icon={VideoCameraIcon}
          title={goneTitle}
          description="D’autres voyages t’attendent chez les créateurs."
          action={{ label: 'Retour', onPress: goBackToCreators }}
        />
      ) : isError ? (
        <ErrorState onRetry={retry} />
      ) : (
        <LoadingState />
      )}
    </Screen>
  );
}
