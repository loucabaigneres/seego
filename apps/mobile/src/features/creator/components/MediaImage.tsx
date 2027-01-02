import { Image } from 'expo-image';
import { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@seego/ui';
import { ImageBrokenIcon } from '@/ui/icons';

/** A trip's photo or video poster, or an icon when its file is missing. Decorative without a label. */
export function MediaImage({
  url,
  label,
  style,
}: {
  url: string | null;
  label?: string;
  style: StyleProp<ViewStyle>;
}) {
  const [failedUrl, setFailedUrl] = useState<string>();

  if (!url || url === failedUrl)
    return (
      <View
        accessible={!!label}
        aria-label={label && `${label}, indisponible`}
        className="items-center justify-center bg-surface"
        style={style}
      >
        <ImageBrokenIcon size={28} color={colors.ink.muted} />
      </View>
    );
  return (
    <View style={style}>
      <Image
        source={url}
        onError={() => setFailedUrl(url)}
        accessible={!!label}
        accessibilityLabel={label}
        accessibilityIgnoresInvertColors
        contentFit="cover"
        style={{ flex: 1 }}
      />
    </View>
  );
}
