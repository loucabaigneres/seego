import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Former entry of "Créer mon voyage": the quiz now comes after "Avant de swiper", on
 * `/discovery`, and only when no country is picked. Kept so older links still land there.
 */
export default function OnboardingScreen() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  return <Redirect href={tripId ? { pathname: '/discovery', params: { tripId } } : '/discovery'} />;
}
