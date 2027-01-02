import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { pluralize } from '@/domain/date';
import { colors } from '@seego/ui';
import { PhotoScrim, Text } from '@/ui';
import { PlayIcon } from '@/ui/icons';

import { formatEuros, offeredLabel, type TripCardData } from '../lib/publicTrip';
import { Counts } from './Counts';
import { CreatorAvatar } from './CreatorAvatar';
import { MediaImage } from './MediaImage';

const openTrip = (tripId: string) =>
  router.push({ pathname: '/creators/trip/[tripId]', params: { tripId } });

export const openCreator = (handle: string) =>
  router.push({ pathname: '/creators/[handle]', params: { handle } });

/** Cover filling its parent: a photo, or the poster of a video with a play mark. */
function Cover({ cover, scrim }: { cover: TripCardData['cover']; scrim: string }) {
  return (
    <>
      {cover && <MediaImage url={cover.imageUrl} style={{ position: 'absolute', inset: 0 }} />}
      <PhotoScrim edge="bottom" className={scrim} />
      {cover?.type === 'video' && (
        <View
          aria-hidden
          className="absolute left-3 top-3 size-7 items-center justify-center rounded-full bg-scrim"
        >
          <PlayIcon size={12} weight="fill" color={colors.ink.inverse} />
        </View>
      )}
    </>
  );
}

/** A published trip in a list: opens its page, and its creator's from the bottom row. */
export function TripCard({ trip }: { trip: TripCardData }) {
  const { handle, avatarUrl } = trip.creator;
  return (
    <View className="overflow-hidden rounded-card bg-surface">
      <Pressable role="link" onPress={() => openTrip(trip.id)} className="active:opacity-80">
        <View className="h-44 justify-end bg-brand p-4">
          {/* Taller than the cover: the text sits in its dense part, readable on a white photo. */}
          <Cover cover={trip.cover} scrim="h-[140%]" />
          {trip.region && (
            <Text variant="overline" tone="inverse">
              {trip.country}
            </Text>
          )}
          <Text variant="title" tone="inverse" numberOfLines={1}>
            {trip.region ?? trip.country}
          </Text>
        </View>
        <View className="gap-2 px-5 pt-4">
          <Text variant="label" numberOfLines={2}>
            {trip.title}
          </Text>
          <Text variant="caption">
            {pluralize(trip.durationDays, 'jour')} · {pluralize(trip.stopCount, 'étape')} ·{' '}
            {offeredLabel(trip.freeDayCount)}
          </Text>
          <Counts likeCount={trip.likeCount} copyCount={trip.copyCount} />
        </View>
      </Pressable>
      <View className="mx-5 mt-3 flex-row items-center justify-between gap-3 border-t border-line py-2">
        <Pressable
          role="link"
          aria-label={`Profil de @${handle}`}
          onPress={() => openCreator(handle)}
          className="min-h-11 shrink flex-row items-center gap-2 active:opacity-80"
        >
          <CreatorAvatar handle={handle} url={avatarUrl} size={28} />
          <Text variant="caption" tone="secondary" className="shrink font-sans-semibold" numberOfLines={1}>
            @{handle}
          </Text>
        </Pressable>
        {trip.priceCents !== null && trip.freeDayCount < trip.durationDays && (
          <Text variant="section" tone="brand">
            {formatEuros(trip.priceCents)}
          </Text>
        )}
      </View>
    </View>
  );
}

/** The same trip as a tile of its creator's grid. */
export function TripTile({ trip, width }: { trip: TripCardData; width: number }) {
  const place = trip.region ?? trip.country;
  return (
    <Pressable
      role="link"
      aria-label={[trip.title, place, pluralize(trip.durationDays, 'jour')].filter(Boolean).join(', ')}
      onPress={() => openTrip(trip.id)}
      className="justify-end overflow-hidden rounded-card bg-brand p-3 active:opacity-80"
      style={{ width, aspectRatio: 4 / 5 }}
    >
      <Cover cover={trip.cover} scrim="h-3/5" />
      <Text variant="caption" tone="inverse" className="font-sans-semibold">
        {pluralize(trip.durationDays, 'jour')}
      </Text>
      <Text variant="section" tone="inverse" numberOfLines={2}>
        {place}
      </Text>
    </Pressable>
  );
}
