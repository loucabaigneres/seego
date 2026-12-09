import { Redirect, useLocalSearchParams } from 'expo-router';

import { ConstraintsStep } from '@/features/discovery/components/ConstraintsStep';
import { SwipeSession } from '@/features/discovery/components/SwipeSession';
import { useDiscoverySession } from '@/features/discovery/hooks/useDiscoverySession';
import { Screen } from '@/ui';

export default function DiscoveryScreen() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  // Same guard as the web's `beforeLoad`: the deck always belongs to a trip.
  if (!tripId) return <Redirect href="/onboarding" />;
  return <Discovery tripId={tripId} />;
}

/** The constraints first, then the deck of the session they start. */
function Discovery({ tripId }: { tripId: string }) {
  const discovery = useDiscoverySession(tripId);

  if (!discovery.session) {
    return (
      <ConstraintsStep
        form={discovery.form}
        onChange={discovery.setForm}
        errors={discovery.errors}
        destinations={discovery.destinations}
        onStart={discovery.start}
        isStarting={discovery.isStarting}
        startFailed={discovery.startFailed}
      />
    );
  }

  return (
    <Screen contentClassName="gap-5 pt-3 pb-4">
      {/* Keyed by session: a new session starts from a fresh deck and a closed result. */}
      <SwipeSession
        key={discovery.session.sessionId}
        session={discovery.session}
        onRestart={discovery.restart}
        canVeto={!discovery.isCityPicked}
      />
    </Screen>
  );
}
