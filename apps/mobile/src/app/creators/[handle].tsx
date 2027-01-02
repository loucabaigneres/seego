import { useLocalSearchParams } from 'expo-router';

import { CreatorProfilePage } from '@/features/creator/components/CreatorProfilePage';

export default function CreatorProfileScreen() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  return <CreatorProfilePage handle={handle} />;
}
