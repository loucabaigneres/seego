import { KeyboardAvoidingView, RefreshControl } from 'react-native';

import { CreateGroupTripButton } from '@/features/group-trip/components/CreateGroupTripButton';
import { GroupTripLinks } from '@/features/group-trip/components/GroupTripLinks';
import { JoinCodeForm } from '@/features/group-trip/components/JoinCodeForm';
import { useProfileRefresh } from '@/features/profile/hooks/useProfileRefresh';
import { GuestInvite } from '@/features/profile/components/GuestInvite';
import { TripList } from '@/features/trips/components/TripList';
import { useAuthSession } from '@/hooks/useAuthSession';
import { colors } from '@seego/ui';
import { Screen, Skeleton } from '@/ui';

export default function TripsScreen() {
  const { isSignedIn, isPending } = useAuthSession();
  const { isRefreshing, refresh } = useProfileRefresh();

  if (isPending) {
    return (
      <Screen edges={['top']} contentClassName="gap-3">
        <Skeleton className="h-9 w-1/2" />
        <Skeleton className="h-24 rounded-card" />
      </Screen>
    );
  }

  if (!isSignedIn) {
    return (
      <Screen scroll edges={['top']}>
        <GuestInvite variant="trips" />
      </Screen>
    );
  }

  return (
    // Lifts the group join code field above the keyboard.
    <KeyboardAvoidingView className="flex-1" behavior="padding">
      <Screen
        scroll
        edges={['top']}
        contentClassName="gap-6"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refresh}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        }
      >
        <TripList
          groupJoin={<JoinCodeForm />}
          groupCreate={<CreateGroupTripButton />}
          groupLinks={<GroupTripLinks />}
        />
      </Screen>
    </KeyboardAvoidingView>
  );
}
