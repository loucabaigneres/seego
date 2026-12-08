import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { useSignOut } from '@/features/auth/hooks/useSignOut';
import { openLegalPage } from '@/features/auth/lib/legal-links';
import { AccountEmail } from '@/features/profile/components/AccountEmail';
import { EditNameForm } from '@/features/profile/components/EditNameForm';
import { PrivacyPolicyLink } from '@/features/profile/components/PrivacyPolicyLink';
import { SettingsHeader } from '@/features/profile/components/SettingsHeader';
import { useProfile } from '@/features/profile/hooks/useProfile';
import { Button, LoadingState, Screen } from '@/ui';
import { SignOutIcon } from '@/ui/icons';

export default function SettingsScreen() {
  const { isSessionPending, isSignedIn, profile } = useProfile();
  const { signOut, isSigningOut } = useSignOut({
    onSignedOut: () => router.dismissTo('/profile'),
  });

  if (isSessionPending) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }
  if (!isSignedIn) return <Redirect href="/profile" />;

  return (
    <Screen scroll contentClassName="gap-7">
      <SettingsHeader />
      <EditNameForm currentName={profile?.user?.name} />
      <AccountEmail email={profile?.user?.email} />
      <PrivacyPolicyLink />
      <Button
        label="Se déconnecter"
        variant="outline"
        icon={SignOutIcon}
        loading={isSigningOut}
        onPress={signOut}
        className="mt-auto"
      />
      <Button
        label="Supprimer mon compte"
        variant="text"
        size="sm"
        onPress={() => router.push('/delete-account')}
      />
      <View className="flex-row justify-center gap-2">
        <Button label="CGU" variant="text" size="sm" onPress={() => openLegalPage('terms')} />
        <Button
          label="Confidentialité"
          variant="text"
          size="sm"
          onPress={() => openLegalPage('privacy')}
        />
      </View>
    </Screen>
  );
}
