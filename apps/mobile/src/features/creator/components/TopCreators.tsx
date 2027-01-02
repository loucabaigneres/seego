import { Pressable, ScrollView, View } from 'react-native';

import { pluralize } from '@/domain/date';
import type { RouterOutputs } from '@/lib/trpc';
import { colors } from '@seego/ui';
import { SCREEN_PADDING, Text } from '@/ui';
import { HeartIcon } from '@/ui/icons';

import { formatCount } from '../lib/publicTrip';
import { CreatorAvatar } from './CreatorAvatar';
import { openCreator } from './TripCard';

/** A row of creators, scrolled sideways up to the edges of the screen. */
export function CreatorRow({ creators }: { creators: RouterOutputs['creators']['top'] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -SCREEN_PADDING }}
      contentContainerStyle={{ gap: 16, paddingHorizontal: SCREEN_PADDING }}
    >
      {creators.map(({ handle, avatarUrl, likeCount }) => (
        <Pressable
          key={handle}
          role="link"
          aria-label={`@${handle}, ${pluralize(likeCount, 'like')}`}
          onPress={() => openCreator(handle)}
          className="w-[76px] items-center gap-1.5 active:opacity-80"
        >
          <View className="rounded-full border-2 border-brand p-[3px]">
            <CreatorAvatar handle={handle} url={avatarUrl} size={62} />
          </View>
          <Text variant="caption" tone="default" className="font-sans-semibold" numberOfLines={1}>
            {handle}
          </Text>
          <View className="flex-row items-center gap-1">
            <HeartIcon size={12} weight="fill" color={colors.brand} />
            <Text variant="caption">{formatCount(likeCount)}</Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}
