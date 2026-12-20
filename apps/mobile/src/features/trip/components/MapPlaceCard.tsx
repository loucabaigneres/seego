import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { categoryMeta } from '@/domain/place';
import { colors } from '@seego/ui';
import { Text } from '@/ui';
import { ArrowSquareOutIcon, XIcon } from '@/ui/icons';

import type { TripActivity } from '../hooks/useTrip';
import type { TripPin } from '../lib/map-pins';
import { stepLabel } from '../lib/steps';
import { CategoryIcon } from './category-icons';
import { openBookingLink } from '@/lib/booking';

export interface MapPlaceCardProps {
  /** `repeated`: planned on several days (the hotel), so no single day or step is given. */
  pin: TripPin<TripActivity> & { repeated: boolean };
  onClose: () => void;
}

/** The place behind the selected pin, laid over the bottom of the map. */
export function MapPlaceCard({ pin, onClose }: MapPlaceCardProps) {
  const { activity } = pin;
  const meta = categoryMeta(activity.category);
  const { sourceUrl } = activity;
  // The map reaches the bottom of the screen: keep the card above the home indicator.
  const { bottom } = useSafeAreaInsets();
  const where = [
    activity.locationName !== activity.title && activity.locationName,
    pin.repeated
      ? 'plusieurs jours'
      : `jour ${pin.dayIndex}, étape ${pin.step} sur ${pin.stepCount}`,
  ].filter(Boolean);

  return (
    <View
      className="absolute inset-x-4 flex-row items-center gap-3.5 rounded-card bg-background p-3"
      style={{ bottom: bottom + 16 }}
    >
      <View
        className="size-[76px] items-center justify-center overflow-hidden rounded-[14px]"
        style={{ backgroundColor: meta.colors.fill }}
      >
        {activity.mainMediaUrl ? (
          <Image
            source={activity.mainMediaUrl}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
        ) : (
          <CategoryIcon category={activity.category} size={28} color={meta.colors.ink} />
        )}
      </View>

      <View className="flex-1 gap-0.5">
        <Text variant="overline">
          {!pin.repeated && (
            <Text className="font-display tracking-normal text-brand">{`${stepLabel(pin.step)} · `}</Text>
          )}
          {meta.label}
        </Text>
        <Text variant="label" numberOfLines={1}>
          {activity.title}
        </Text>
        <Text variant="caption" numberOfLines={2}>
          {where.join(' · ')}
        </Text>
        {sourceUrl && (
          <Pressable
            role="link"
            onPress={() =>
              openBookingLink({ url: sourceUrl, bookingUrl: activity.bookingUrl }, 'trip_map')
            }
            hitSlop={8}
            className="flex-row items-center gap-1 self-start py-1 active:opacity-80"
          >
            <Text variant="caption" tone="brand" className="font-sans-semibold">
              Voir l’offre
            </Text>
            <ArrowSquareOutIcon size={14} color={colors.brand} />
          </Pressable>
        )}
      </View>

      <Pressable
        role="button"
        aria-label="Fermer"
        onPress={onClose}
        className="size-11 items-center justify-center self-start rounded-full active:opacity-80"
      >
        <XIcon size={20} color={colors.ink.muted} />
      </Pressable>
    </View>
  );
}
