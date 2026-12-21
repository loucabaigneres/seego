import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import Sortable from 'react-native-sortables';

import type { RouterOutputs } from '@/lib/trpc';
import { colors } from '@seego/ui';
import { IconButton, Spinner, Text } from '@/ui';
import { ArrowCounterClockwiseIcon, PlayIcon, StarIcon, XIcon } from '@/ui/icons';

import type { UploadItem } from '../hooks/useMediaUpload';
import { formatDuration } from '../lib/media';

export type ReadyMedia = RouterOutputs['creatorTrip']['get']['media'][number];

/**
 * An uploaded media of the sortable grid: tap to open it, long press to drag it.
 * Screen readers can't drag: they get « Déplacer avant / après » actions instead.
 */
export function ReadyTile({
  media,
  size,
  onPress,
  onMove,
}: {
  media: ReadyMedia;
  size: number;
  onPress: () => void;
  onMove: (step: -1 | 1) => void;
}) {
  const isVideo = media.type === 'video';
  return (
    <Sortable.Touchable
      onTap={onPress}
      accessible
      role="button"
      accessibilityLabel={`${isVideo ? 'Vidéo' : 'Photo'}${media.isCover ? ', couverture' : ''}`}
      accessibilityHint="Ouvre l’aperçu. Reste appuyé pour la déplacer."
      accessibilityActions={[
        { name: 'before', label: 'Déplacer avant' },
        { name: 'after', label: 'Déplacer après' },
      ]}
      onAccessibilityAction={({ nativeEvent }) => onMove(nativeEvent.actionName === 'before' ? -1 : 1)}
      className="overflow-hidden rounded-xl bg-surface"
      style={{ width: size, height: size }}
    >
      <Image
        source={isVideo ? media.thumbnailUrl : media.url}
        accessibilityIgnoresInvertColors
        contentFit="cover"
        style={{ width: size, height: size }}
      />
      {media.isCover && (
        // Icon only: a text badge hides the photo on a ~100 px tile; the label says « couverture ».
        <View
          aria-hidden
          className="absolute left-1.5 top-1.5 size-6 items-center justify-center rounded-full bg-cta"
        >
          <StarIcon size={14} weight="fill" color={colors.brand} />
        </View>
      )}
      {isVideo && (
        <View className="absolute bottom-1.5 right-1.5 flex-row items-center gap-1 rounded-full bg-scrim px-2 py-0.5">
          <PlayIcon size={12} weight="fill" color={colors.ink.inverse} />
          <Text variant="caption" tone="inverse">
            {media.durationMs ? formatDuration(media.durationMs) : ''}
          </Text>
        </View>
      )}
    </Sortable.Touchable>
  );
}

/** A media on its way: compression, upload progress, or the error with a retry. */
export function UploadTile({
  item,
  size,
  onRetry,
  onCancel,
}: {
  item: UploadItem;
  size: number;
  onRetry: () => void;
  onCancel: () => void;
}) {
  return (
    <View className="overflow-hidden rounded-xl bg-surface" style={{ width: size, height: size }}>
      {item.previewUri && (
        <Image
          source={item.previewUri}
          accessibilityIgnoresInvertColors
          contentFit="cover"
          style={{ width: size, height: size, opacity: 0.4 }}
        />
      )}
      <View className="absolute inset-0 items-center justify-center gap-1 p-2">
        {item.status === 'error' ? (
          <Pressable
            onPress={onRetry}
            accessibilityLabel={`Réessayer l’envoi. ${item.error ?? ''}`}
            className="items-center gap-1 active:opacity-80"
          >
            <ArrowCounterClockwiseIcon size={24} color={colors.brand} />
            <Text variant="caption" tone="brand" className="text-center" numberOfLines={3}>
              {item.error ?? 'Réessayer'}
            </Text>
          </Pressable>
        ) : (
          <>
            <Spinner />
            <Text variant="caption" tone="brand">
              {item.status === 'preparing' ? 'Compression' : `${Math.round(item.progress * 100)} %`}
            </Text>
          </>
        )}
      </View>
      <IconButton
        label="Annuler l’envoi"
        icon={XIcon}
        variant="scrim"
        onPress={onCancel}
        className="absolute right-0 top-0"
      />
    </View>
  );
}
