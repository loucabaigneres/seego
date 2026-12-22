import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useWindowDimensions, View } from 'react-native';

import { Button, Sheet } from '@/ui';
import { confirmDestructive } from '@/ui/confirm';
import { StarIcon, TrashIcon } from '@/ui/icons';

import type { ReadyMedia } from './MediaTiles';

function Video({ url, width, height }: { url: string; width: number; height: number }) {
  // No autoplay: the creator starts it with the native controls.
  const player = useVideoPlayer(url);
  return <VideoView player={player} nativeControls contentFit="contain" style={{ width, height }} />;
}

/** The media full width, with its actions (reordering is a long press in the grid). */
export function MediaPreview({
  media,
  onClose,
  onMakeCover,
  onRemove,
}: {
  media: ReadyMedia | null;
  onClose: () => void;
  onMakeCover: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const { width, height } = useWindowDimensions();
  const boxWidth = width - 48;
  const boxHeight = height * 0.5;
  const label = media?.type === 'video' ? 'cette vidéo' : 'cette photo';

  const remove = () => {
    if (!media) return;
    const { id } = media;
    confirmDestructive({
      title: `Supprimer ${label} ?`,
      message: 'Elle sera retirée de ton voyage.',
      confirmLabel: 'Supprimer',
      onConfirm: () => {
        onRemove(id);
        onClose();
      },
    });
  };

  return (
    <Sheet visible={media !== null} onClose={onClose} title="Aperçu">
      <View className="gap-4">
        {media?.type === 'video' ? (
          <Video url={media.url} width={boxWidth} height={boxHeight} />
        ) : media ? (
          <Image
            source={media.url}
            accessibilityIgnoresInvertColors
            contentFit="contain"
            style={{ width: boxWidth, height: boxHeight }}
          />
        ) : null}
        <View className="gap-1">
          {media && !media.isCover && (
            <Button
              label="Mettre en couverture"
              variant="text"
              icon={StarIcon}
              onPress={() => {
                onMakeCover(media.id);
                onClose();
              }}
            />
          )}
          <Button label="Supprimer" variant="text" icon={TrashIcon} onPress={remove} />
        </View>
      </View>
    </Sheet>
  );
}
