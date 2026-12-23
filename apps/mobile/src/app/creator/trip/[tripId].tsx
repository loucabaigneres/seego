import { useLocalSearchParams } from 'expo-router';

import { TripWizard } from '@/features/creator/components/TripWizard';

export default function CreatorTripWizardScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <TripWizard key={tripId} tripId={tripId} />;
}
