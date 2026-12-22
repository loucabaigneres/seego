import { Image } from 'expo-image';
import { View } from 'react-native';

import type { RouterOutputs } from '@/lib/trpc';
import { Button, Card, Notice, Text } from '@/ui';
import { PlusIcon } from '@/ui/icons';

import { useCreateCreatorTrip } from '../hooks/useCreateCreatorTrip';

type CreatorProfile = NonNullable<RouterOutputs['creator']['myApplication']['profile']>;

const AVATAR_SIZE = 72;

/** Temporary creator space until the dashboard (T-954), with the entry to the wizard. */
export function CreatorSpace({ profile, image }: { profile: CreatorProfile; image?: string | null }) {
  const avatar = profile.avatarUrl ?? image;
  const creation = useCreateCreatorTrip();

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
      <Card className="gap-3">
        <Text variant="label">Publie ton premier voyage</Text>
        <Text variant="caption">
          Partage tes photos, tes vidéos et ton itinéraire avec la communauté Seego.
        </Text>
        <Button
          label="Créer un voyage"
          icon={PlusIcon}
          loading={creation.isPending}
          onPress={creation.create}
        />
        {creation.error && <Notice message={creation.error} />}
      </Card>
    </View>
  );
}
