import { useLocalSearchParams } from 'expo-router';

import { StopScreen } from '@/features/creator/components/StopScreen';

export default function CreatorTripStopScreen() {
  const { tripId, day, stopId } = useLocalSearchParams<{
    tripId: string;
    day: string;
    stopId?: string;
  }>();
  return <StopScreen key={stopId ?? day} tripId={tripId} dayNumber={Number(day) || 1} stopId={stopId} />;
}
