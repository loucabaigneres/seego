import { router } from 'expo-router';

import { UpdateBanner } from '@/features/app-update/components/UpdateBanner';
import { ConsentSheet } from '@/features/consent/components/ConsentSheet';
import { ChoiceCard } from '@/features/home/components/ChoiceCard';
import { DraftResume } from '@/features/home/components/DraftResume';
import { HomeHero } from '@/features/home/components/HomeHero';
import { useMyTrips } from '@/features/trips/hooks/useMyTrips';
import { tripDisplayTitle } from '@/domain/trip-summary';
import { useAuthSession } from '@/hooks/useAuthSession';
import { track } from '@/lib/analytics';
import { Reveal, Screen } from '@/ui';
import { CompassIcon } from '@/ui/icons';

// Rome, the Colosseum at dusk (Unsplash License, same photo as the web home). Photo: David Köhler
const GUIDE_PHOTO =
  'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=900&h=720&q=75';

export default function HomeScreen() {
  const { user, isSignedIn } = useAuthSession();
  // Optional shortcut: hidden while loading or on error, the Trips tab has the full states.
  const { trips } = useMyTrips({ enabled: isSignedIn });
  // mergeTrips sorts newest first, so this is the latest draft.
  const draft = trips.find((trip) => trip.status === 'draft');

  return (
    <Screen scroll edges={['top']} contentClassName="gap-6 pt-3">
      <Reveal order={0}>
        <HomeHero userName={user?.name} />
      </Reveal>
      <UpdateBanner />

      <Reveal order={1}>
        <ChoiceCard
          featured
          icon={CompassIcon}
          photo={GUIDE_PHOTO}
          eyebrow="Tes repères · 1 minute"
          title="Créer mon voyage"
          description="Tes dates, ton budget, tes envies : on vise juste du premier coup."
          cta="Créer mon voyage"
          onPress={() => {
            track('trip_start_clicked', { mode: 'guided', source: 'hero' });
            router.push('/discovery');
          }}
        />
      </Reveal>
      {draft && (
        <Reveal order={2}>
          <DraftResume
            title={draft.title?.trim() || draft.destination?.trim() || tripDisplayTitle(draft)}
            onPress={() =>
              router.push({ pathname: '/trip/[tripId]', params: { tripId: draft.id } })
            }
          />
        </Reveal>
      )}

      <ConsentSheet />
    </Screen>
  );
}
