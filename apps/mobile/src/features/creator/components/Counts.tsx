import { View } from 'react-native';

import { pluralize } from '@/domain/date';
import { colors } from '@seego/ui';
import { Text } from '@/ui';
import { CopyIcon, HeartIcon } from '@/ui/icons';

import { formatCount } from '../lib/publicTrip';

/** Likes and copies of a trip. */
export function Counts({ likeCount, copyCount }: { likeCount: number; copyCount: number }) {
  return (
    <View
      accessible
      aria-label={`${pluralize(likeCount, 'like')}, ${pluralize(copyCount, 'copie')}`}
      className="flex-row gap-4"
    >
      {(
        [
          [HeartIcon, likeCount],
          [CopyIcon, copyCount],
        ] as const
      ).map(([Icon, count], index) => (
        <View key={index} className="flex-row items-center gap-1">
          <Icon size={16} color={colors.brand} />
          <Text variant="caption">{formatCount(count)}</Text>
        </View>
      ))}
    </View>
  );
}
