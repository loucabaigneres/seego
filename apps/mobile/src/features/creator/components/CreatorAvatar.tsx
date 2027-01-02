import { Image } from 'expo-image';
import { View } from 'react-native';

import { Text } from '@/ui';

/** A creator's picture, or the initial of the handle. Decorative: the handle is written next to it. */
export function CreatorAvatar({
  handle,
  url,
  size,
}: {
  handle: string;
  url?: string | null;
  size: number;
}) {
  if (url)
    return (
      <Image
        source={url}
        accessibilityIgnoresInvertColors
        style={{ width: size, height: size, borderRadius: size / 2 }}
        contentFit="cover"
      />
    );
  return (
    <View
      aria-hidden
      className="items-center justify-center rounded-full bg-brand"
      style={{ width: size, height: size }}
    >
      <Text
        tone="accent"
        className="font-display"
        allowFontScaling={false}
        style={{ fontSize: size * 0.42, lineHeight: size * 0.55 }}
      >
        {handle.charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}
