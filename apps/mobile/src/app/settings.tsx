import { useSignOut } from '@/features/auth/hooks/useSignOut';
import { openLegalPage, type LEGAL_PATHS } from '@/features/auth/lib/legal-links';
import { ConsentSetting } from '@/features/consent/components/ConsentSetting';
import { AccountEmail } from '@/features/profile/components/AccountEmail';
import { EditNameForm } from '@/features/profile/components/EditNameForm';
import { SettingsHeader } from '@/features/profile/components/SettingsHeader';
import { useProfile } from '@/features/profile/hooks/useProfile';
import { Button, LoadingState, Screen, Text } from '@/ui';
import { SignOutIcon } from '@/ui/icons';
import Constants from 'expo-constants';
import { Redirect, router } from 'expo-router';
import { Pressable, View } from 'react-native';

/** Small grey footer link to a legal page on the web app. */
function LegalLink({ label, page }: { label: string; page: keyof typeof LEGAL_PATHS }) {
  return (
    <Pressable role="link" onPress={() => openLegalPage(page)} className="py-2 active:opacity-60">
      <Text variant="caption">{label}</Text>
    </Pressable>
  );
}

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
      <ConsentSetting />
      <View className="mt-auto gap-2.5">
        <Button
          label="Se déconnecter"
          icon={SignOutIcon}
          loading={isSigningOut}
          onPress={signOut}
        />
        <Button
          label="Supprimer mon compte"
          variant="outline"
          onPress={() => router.push('/delete-account')}
        />
      </View>
      <View className="flex-row flex-wrap items-center justify-center gap-2">
        <LegalLink label="CGU" page="terms" />
        <Text variant="caption" aria-hidden>
          ·
        </Text>
        <LegalLink label="Politique de confidentialité" page="privacy" />
        <Text variant="caption" aria-hidden>
          ·
        </Text>
        <LegalLink label="Mentions légales" page="legalNotice" />
      </View>
      <Text variant="caption" className="text-center">
        Version {Constants.expoConfig?.version}
      </Text>
    </Screen>
  );
}
