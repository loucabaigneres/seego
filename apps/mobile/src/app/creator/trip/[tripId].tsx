import { router, useLocalSearchParams } from 'expo-router';
import type { ScrollView } from 'react-native';
import { useAnimatedRef } from 'react-native-reanimated';

import { MediaStep } from '@/features/creator/components/MediaStep';
import { Screen, StepHeader } from '@/ui';

const STEPS = 5;

/** Publishing wizard (T-948 adds the next steps); only « 1 · Médias » for now. */
export default function CreatorTripWizardScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  // Lets the media grid scroll the page while a media is dragged to an edge.
  const scrollRef = useAnimatedRef<ScrollView>();

  return (
    <Screen scroll scrollRef={scrollRef} contentClassName="gap-6">
      <StepHeader
        label={`Étape 1 sur ${STEPS}`}
        backLabel="Retour à l’espace créateur"
        progress={1 / STEPS}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/creator'))}
      />
      <MediaStep tripId={tripId} scrollableRef={scrollRef} />
    </Screen>
  );
}
