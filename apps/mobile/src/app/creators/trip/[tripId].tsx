import { useLocalSearchParams } from 'expo-router';

import { PublicTrip } from '@/features/creator/components/PublicTrip';

export default function PublicTripScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <PublicTrip key={tripId} tripId={tripId} />;
}
