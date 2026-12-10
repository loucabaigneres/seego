import { HomeHero } from '@/features/home/components/HomeHero';
import { HowItWorks } from '@/features/home/components/HowItWorks';
import { SampleItinerary } from '@/features/home/components/SampleItinerary';
import { StartChoices } from '@/features/home/components/StartChoices';
import { track } from '@/lib/analytics';
import { seo } from '@/lib/seo';
import { createFileRoute, useNavigate } from '@tanstack/react-router';

export const Route = createFileRoute('/')({
  head: () =>
    seo({
      title: 'Seego — Ton prochain voyage, trouvé en un swipe',
      description:
        "Trouve ta prochaine escapade : swipe les lieux qui t'inspirent, Seego assemble l'itinéraire, les hébergements et les trajets.",
      path: '/',
    }),
  component: IndexPage,
});

function IndexPage() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-1 flex-col bg-background">
      <HomeHero
        actions={
          <StartChoices
            onStart={() => {
              track('trip_start_clicked', { mode: 'guided', source: 'hero' });
              navigate({ to: '/onboarding' });
            }}
          />
        }
      />
      <SampleItinerary
        onStart={() => {
          track('trip_start_clicked', { mode: 'guided', source: 'sample_itinerary' });
          navigate({ to: '/onboarding' });
        }}
      />
      <HowItWorks />
    </div>
  );
}
