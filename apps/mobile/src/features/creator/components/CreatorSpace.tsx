import { Image } from 'expo-image';
import { View } from 'react-native';

import type { RouterOutputs } from '@/lib/trpc';
import { Card, Text } from '@/ui';

type CreatorProfile = NonNullable<RouterOutputs['creator']['myApplication']['profile']>;

const AVATAR_SIZE = 72;

/** Temporary creator space until the dashboard (T-954). */
export function CreatorSpace({ profile, image }: { profile: CreatorProfile; image?: string | null }) {
  const avatar = profile.avatarUrl ?? image;

  return (
    <View className="gap-6">
      <View className="flex-row items-center gap-4">
        {avatar ? (
          <Image
            source={avatar}
            accessibilityIgnoresInvertColors
            style={{ width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2 }}
            contentFit="cover"
          />
        ) : (
          <View
            aria-hidden
            className="items-center justify-center rounded-full bg-brand"
            style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}
          >
            <Text variant="title" tone="accent">
              {profile.handle.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
        <View className="min-w-0 flex-1 gap-1">
          <Text variant="overline" tone="brand">
            Espace créateur
          </Text>
          <Text variant="section" role="heading" numberOfLines={1}>
            @{profile.handle}
          </Text>
        </View>
      </View>
      <Card className="gap-2">
        <Text variant="label">Bientôt : publier ton premier voyage</Text>
        <Text variant="caption">
          Tu pourras bientôt partager tes itinéraires avec la communauté Seego depuis cet espace.
        </Text>
      </Card>
    </View>
  );
}
