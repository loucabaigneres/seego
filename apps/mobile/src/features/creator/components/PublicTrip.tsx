import { View } from 'react-native';

import { Button, Screen, Text } from '@/ui';
import { LockSimpleIcon } from '@/ui/icons';

import { usePublicTrip } from '../hooks/usePublicPages';
import { formatEuros } from '../lib/publicTrip';
import { BackButton } from './BackButton';
import { PublicPageState } from './PublicPageState';
import { TripPage } from './TripPage';

/** The page of a published trip. */
export function PublicTrip({ tripId }: { tripId: string }) {
  const { trip, ...state } = usePublicTrip(tripId);

  if (!trip) return <PublicPageState goneTitle="Ce voyage n’est plus disponible" {...state} />;

  const isLocked = trip.days.some((day) => !day.isFree);
  return (
    <Screen
      scroll
      contentClassName="p-0"
      footer={
        isLocked && (
          // The purchase comes with T-958: until then the button only announces it.
          <View className="flex-row items-center gap-4 border-t border-line px-6 pb-2 pt-3">
            {trip.priceCents !== null && (
              <View accessible>
                <Text variant="section">{formatEuros(trip.priceCents)}</Text>
                <Text variant="caption">paiement unique</Text>
              </View>
            )}
            <Button label="Bientôt disponible" icon={LockSimpleIcon} disabled className="flex-1" />
          </View>
        )
      }
    >
      <TripPage trip={trip} />
      <BackButton variant="scrim" className="absolute left-4 top-4" />
    </Screen>
  );
}
