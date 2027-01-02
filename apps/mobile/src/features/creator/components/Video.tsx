import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@seego/ui';
import { Text } from '@/ui';
import { VideoCameraSlashIcon } from '@/ui/icons';

/** Starts with the native controls, or at once with `playNow`: only after a tap, never by itself. */
export function Video({
  url,
  playNow = false,
  style,
}: {
  url: string;
  playNow?: boolean;
  style: StyleProp<ViewStyle>;
}) {
  const player = useVideoPlayer(url, (created) => {
    if (playNow) created.play();
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  if (status === 'error')
    return (
      <View
        accessible
        role="alert"
        className="items-center justify-center gap-2 bg-surface"
        style={style}
      >
        <VideoCameraSlashIcon size={28} color={colors.ink.muted} />
        <Text variant="caption">Vidéo indisponible</Text>
      </View>
    );
  return <VideoView player={player} nativeControls contentFit="contain" style={style} />;
}
