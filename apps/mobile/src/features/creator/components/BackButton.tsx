import { router } from 'expo-router';

import { IconButton } from '@/ui';
import { ArrowLeftIcon } from '@/ui/icons';

/** Back, or to the Creators tab when the page was opened by a link. */
export function goBackToCreators() {
  if (router.canGoBack()) router.back();
  else router.replace('/creators');
}

export function BackButton({
  variant,
  className,
}: {
  variant?: 'ghost' | 'scrim';
  className?: string;
}) {
  return (
    <IconButton
      label="Retour"
      icon={ArrowLeftIcon}
      variant={variant}
      onPress={goBackToCreators}
      className={className}
    />
  );
}
