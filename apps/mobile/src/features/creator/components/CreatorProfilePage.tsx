import * as WebBrowser from 'expo-web-browser';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { colors } from '@seego/ui';
import { cn, EmptyState, SCREEN_PADDING, Screen, Text } from '@/ui';
import {
  InstagramLogoIcon,
  SuitcaseRollingIcon,
  TiktokLogoIcon,
  YoutubeLogoIcon,
} from '@/ui/icons';

import { useCreatorProfile } from '../hooks/usePublicPages';
import { formatCount } from '../lib/publicTrip';
import { BackButton } from './BackButton';
import { CreatorAvatar } from './CreatorAvatar';
import { PublicPageState } from './PublicPageState';
import { TripTile } from './TripCard';

const GRID_GAP = 12;
const NETWORKS = [
  { id: 'tiktok', label: 'TikTok', icon: TiktokLogoIcon },
  { id: 'instagram', label: 'Instagram', icon: InstagramLogoIcon },
  { id: 'youtube', label: 'YouTube', icon: YoutubeLogoIcon },
] as const;

/** A creator's public page: who they are, and their published trips. */
export function CreatorProfilePage({ handle }: { handle: string }) {
  const { profile, ...state } = useCreatorProfile(handle);
  const { width } = useWindowDimensions();

  if (!profile) return <PublicPageState goneTitle="Ce profil n’est plus disponible" {...state} />;

  const stats = [
    { label: profile.stats.trips > 1 ? 'voyages' : 'voyage', value: profile.stats.trips },
    { label: profile.stats.likes > 1 ? 'likes' : 'like', value: profile.stats.likes },
    { label: profile.stats.copies > 1 ? 'copies' : 'copie', value: profile.stats.copies },
  ];

  return (
    <Screen scroll contentClassName="gap-6 pt-2">
      <BackButton className="-ml-2.5" />
      <View className="flex-row items-center gap-4">
        <View className="rounded-full border-2 border-brand p-1">
          <CreatorAvatar handle={profile.handle} url={profile.avatarUrl} size={84} />
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <Text variant="overline">Créateur Seego</Text>
          <Text variant="title" role="heading" className="text-[28px] leading-[32px]" numberOfLines={2}>
            @{profile.handle}
          </Text>
        </View>
      </View>
      {profile.bio && <Text tone="secondary">{profile.bio}</Text>}

      <View className="flex-row rounded-card bg-surface py-4">
        {stats.map(({ label, value }, index) => (
          <View
            key={label}
            accessible
            className={cn('flex-1 items-center', index > 0 && 'border-l border-line')}
          >
            <Text variant="section">{formatCount(value)}</Text>
            <Text variant="caption">{label}</Text>
          </View>
        ))}
      </View>

      <Networks links={profile.socialLinks} />

      <Text variant="section" role="heading">
        Voyages
      </Text>
      {profile.trips.length === 0 ? (
        <EmptyState
          className="flex-none"
          icon={SuitcaseRollingIcon}
          title="Pas encore de voyage"
          description="Ce créateur n’a rien publié pour le moment."
        />
      ) : (
        <View className="flex-row flex-wrap" style={{ gap: GRID_GAP }}>
          {profile.trips.map((trip) => (
            <TripTile
              key={trip.id}
              trip={trip}
              width={Math.floor((width - 2 * SCREEN_PADDING - GRID_GAP) / 2)}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

function Networks({ links }: { links: Partial<Record<(typeof NETWORKS)[number]['id'], string>> }) {
  const shown = NETWORKS.flatMap((network) => {
    const url = links[network.id];
    return url ? [{ ...network, url }] : [];
  });
  if (shown.length === 0) return null;
  return (
    <View className="flex-row flex-wrap gap-2">
      {shown.map(({ id, label, icon: Icon, url }) => (
        <Pressable
          key={id}
          role="link"
          onPress={() => void WebBrowser.openBrowserAsync(url)}
          className="min-h-11 flex-row items-center gap-2 rounded-full border border-line-strong px-4 active:opacity-80"
        >
          <Icon size={20} color={colors.brand} />
          <Text className="font-sans-medium text-control text-brand">{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
