import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { colors } from '@seego/ui';
import { Tag, Text } from '@/ui';
import { CheckIcon } from '@/ui/icons';

import {
  durationLabel,
  featureLabels,
  formatEuros,
  offeredLabel,
  routeStops,
  transportsLabel,
  unlockItems,
  type PublicTrip,
} from '../lib/publicTrip';
import { destinationLabel } from '../lib/tripInfos';
import { Counts } from './Counts';
import { CreatorAvatar } from './CreatorAvatar';
import { PublicDays } from './PublicDays';
import { openCreator } from './TripCard';
import { TripGallery } from './TripGallery';

/**
 * A trip as travelers see it, from its data alone: no request and no screen around it, so the
 * wizard can show it as a preview (T-950).
 */
export function TripPage({ trip }: { trip: PublicTrip }) {
  const { handle, avatarUrl } = trip.creator;
  const freeDays = trip.days.filter((day) => day.isFree).length;
  const route = routeStops(trip.days);
  const features = featureLabels(trip.features);
  const facts = [
    { label: 'Durée', value: durationLabel(trip.durationDays) },
    {
      label: 'Budget estimé',
      value: trip.budgetPerPersonCents !== null && `≈ ${formatEuros(trip.budgetPerPersonCents)} / pers.`,
    },
    { label: 'Meilleure période', value: trip.bestPeriod },
    { label: 'Sur place', value: transportsLabel(trip.transports) },
  ].filter(({ value }) => value);

  return (
    <View className="gap-6">
      <TripGallery media={trip.media} />
      <View className="gap-7 px-6 pb-6">
        <View className="gap-2">
          <Text variant="overline">{destinationLabel(trip.country ?? '', trip.region ?? '')}</Text>
          <Text variant="title" role="heading">
            {trip.title}
          </Text>
          {trip.shortDescription && <Text tone="secondary">{trip.shortDescription}</Text>}
        </View>

        <View className="flex-row flex-wrap items-center justify-between gap-3">
          <Pressable
            role="link"
            aria-label={`Profil de @${handle}`}
            onPress={() => openCreator(handle)}
            className="min-h-11 shrink flex-row items-center gap-2.5 active:opacity-80"
          >
            <CreatorAvatar handle={handle} url={avatarUrl} size={44} />
            <Text variant="label" className="shrink" numberOfLines={1}>
              @{handle}
            </Text>
          </Pressable>
          <Counts likeCount={trip.likeCount} copyCount={trip.copyCount} />
        </View>

        <Section title="L’essentiel">
          <View className="flex-row flex-wrap gap-2.5">
            {facts.map(({ label, value }) => (
              <View key={label} accessible className="min-w-[45%] flex-1 rounded-card bg-surface px-4 py-3.5">
                <Text variant="caption">{label}</Text>
                <Text variant="label">{value}</Text>
              </View>
            ))}
          </View>
          {features.length > 0 && (
            <View className="flex-row flex-wrap gap-1.5">
              {features.map((label) => (
                <Tag
                  key={label}
                  label={label}
                  capitalize={false}
                  className="bg-success"
                  textClassName="text-ink-inverse"
                />
              ))}
            </View>
          )}
          {trip.featuresNote && <Text variant="caption">{trip.featuresNote}</Text>}
        </Section>

        {route.length > 0 && (
          <Section title="Le parcours">
            <View accessible aria-label={route.join(', puis ')} className="flex-row flex-wrap items-center gap-1.5">
              {route.map((title, index) => (
                <View key={index} className="max-w-full flex-row items-center gap-1.5">
                  {index > 0 && <Text tone="muted">→</Text>}
                  <Tag label={title} capitalize={false} className="shrink py-2" />
                </View>
              ))}
            </View>
          </Section>
        )}

        <Section title="Jour par jour" caption={offeredLabel(freeDays)}>
          <PublicDays days={trip.days} media={trip.media} />
        </Section>

        {freeDays < trip.durationDays && (
          <Section title="Ce que tu débloques">
            {unlockItems(trip.stopCount).map((item) => (
              <View key={item} className="flex-row gap-2.5">
                <CheckIcon size={20} color={colors.success.DEFAULT} />
                <Text tone="secondary" className="flex-1">
                  {item}
                </Text>
              </View>
            ))}
          </Section>
        )}
      </View>
    </View>
  );
}

function Section({
  title,
  caption,
  children,
}: {
  title: string;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <View className="gap-3">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text variant="section" role="heading">
          {title}
        </Text>
        {caption && <Text variant="caption">{caption}</Text>}
      </View>
      {children}
    </View>
  );
}
