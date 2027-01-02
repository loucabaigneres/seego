import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { pluralize } from '@/domain/date';
import { categoryColors, colors } from '@seego/ui';
import { cn, Tag, Text } from '@/ui';
import { ArrowSquareOutIcon, CaretDownIcon, CaretUpIcon, LockSimpleIcon, MapPinIcon } from '@/ui/icons';

import { dayLabel } from '../lib/itinerary';
import { formatEuros, type OfferedStop, type PublicDay, type PublicTrip } from '../lib/publicTrip';
import { FEATURE_LABELS, formatStopDuration, type StopFeature } from '../lib/stopForm';
import { LINK_LABELS } from '../lib/stopLinks';
import { MediaImage } from './MediaImage';
import { STOP_TYPES } from './stop-types';

/** The days of a trip: the offered ones unfold, the others only give their title. */
export function PublicDays({ days, media }: Pick<PublicTrip, 'days' | 'media'>) {
  const [openDay, setOpenDay] = useState(days.find((day) => day.isFree)?.dayNumber ?? null);
  return (
    <View className="rounded-card bg-surface px-4 py-1">
      {days.map((day, index) => (
        <View key={day.dayNumber} className={cn(index > 0 && 'border-t border-line')}>
          {day.isFree ? (
            <OfferedDay
              day={day}
              media={media}
              isOpen={day.dayNumber === openDay}
              onToggle={() => setOpenDay(day.dayNumber === openDay ? null : day.dayNumber)}
            />
          ) : (
            <View
              accessible
              aria-label={`${dayLabel(day)}, verrouillé`}
              className="min-h-16 flex-row items-center gap-3 py-3"
            >
              <DayHead day={day} caption="Verrouillé" />
              <LockSimpleIcon size={20} color={colors.ink.muted} />
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

function DayHead({ day, caption }: { day: PublicDay; caption: string }) {
  return (
    <>
      <View className="size-9 items-center justify-center rounded-full bg-background">
        <Text variant="caption" tone="brand" className="font-sans-semibold">
          J{day.dayNumber}
        </Text>
      </View>
      <View className="flex-1">
        <Text variant="label" numberOfLines={2}>
          {day.title ?? `Jour ${day.dayNumber}`}
        </Text>
        <Text variant="caption">{caption}</Text>
      </View>
    </>
  );
}

function OfferedDay({
  day,
  media,
  isOpen,
  onToggle,
}: {
  day: Extract<PublicDay, { isFree: true }>;
  media: PublicTrip['media'];
  isOpen: boolean;
  onToggle: () => void;
}) {
  const Caret = isOpen ? CaretUpIcon : CaretDownIcon;
  const caption = `Offert · ${day.stops.length ? pluralize(day.stops.length, 'étape') : 'aucune étape'}`;
  return (
    <>
      <Pressable
        role="button"
        aria-expanded={isOpen}
        aria-label={`${dayLabel(day)}, ${caption}`}
        onPress={onToggle}
        className="min-h-16 flex-row items-center gap-3 py-3 active:opacity-80"
      >
        <DayHead day={day} caption={caption} />
        <Caret size={20} color={colors.brand} />
      </Pressable>
      {isOpen && day.stops.length > 0 && (
        <View className="gap-2 pb-4">
          {day.stops.map((stop) => (
            <Stop
              key={stop.id}
              stop={stop}
              photoUrl={media.find((item) => item.id === stop.photoMediaId)?.url}
            />
          ))}
        </View>
      )}
    </>
  );
}

function Stop({ stop, photoUrl }: { stop: OfferedStop; photoUrl?: string }) {
  const { fill, ink } = categoryColors[stop.type];
  const facts = [
    stop.startTime,
    stop.durationMin && formatStopDuration(stop.durationMin),
    stop.priceCents !== null && (stop.priceCents ? `${formatEuros(stop.priceCents)} / pers.` : 'Gratuit'),
  ].filter(Boolean);
  const address = stop.location.address ?? stop.location.city;

  return (
    <View className="overflow-hidden rounded-field bg-background">
      {photoUrl && <MediaImage url={photoUrl} style={{ height: 160 }} />}
      <View className="gap-2 p-3.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: fill }}>
            <Text variant="caption" className="font-sans-semibold" style={{ color: ink }}>
              {STOP_TYPES[stop.type].label}
            </Text>
          </View>
          {facts.length > 0 && <Text variant="caption">{facts.join(' · ')}</Text>}
        </View>
        <Text variant="label">{stop.name}</Text>
        {address && (
          <View className="flex-row gap-1.5">
            <MapPinIcon size={16} color={colors.brand} />
            <Text variant="caption" className="flex-1">
              {address}
            </Text>
          </View>
        )}
        {stop.tip && <Text tone="secondary">{stop.tip}</Text>}
        {stop.features.length > 0 && (
          <View className="flex-row flex-wrap gap-1.5">
            {stop.features.map((feature) => (
              <Tag
                key={feature}
                label={FEATURE_LABELS[feature as StopFeature] ?? feature}
                capitalize={false}
              />
            ))}
          </View>
        )}
        {stop.links.map((link) => (
          <Pressable
            key={link.url}
            role="link"
            onPress={() => void WebBrowser.openBrowserAsync(link.url)}
            className="min-h-11 flex-row items-center gap-1.5 self-start active:opacity-80"
          >
            <Text variant="label" tone="brand" className="text-control">
              {LINK_LABELS[link.type]}
            </Text>
            <ArrowSquareOutIcon size={16} color={colors.brand} />
            {link.isAffiliate && <Text variant="caption">Lien affilié</Text>}
          </Pressable>
        ))}
      </View>
    </View>
  );
}
