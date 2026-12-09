import { router } from 'expo-router';
import { KeyboardAvoidingView, View } from 'react-native';

import { CreatorApplicationForm } from '@/features/creator/components/CreatorApplicationForm';
import { IconButton, Screen, Text } from '@/ui';
import { ArrowLeftIcon } from '@/ui/icons';

export default function CreatorApplyScreen() {
  return (
    <KeyboardAvoidingView className="flex-1" behavior="padding">
      <Screen scroll contentClassName="gap-6">
        <IconButton
          label="Retour"
          icon={ArrowLeftIcon}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
          className="-ml-2.5"
        />
        <View className="gap-2">
          <Text variant="overline" tone="brand">
            Créateurs Seego
          </Text>
          <Text variant="title" role="heading">
            Rejoins les créateurs
          </Text>
          <Text variant="caption">
            Tu partages déjà tes voyages sur les réseaux ? Présente-toi, l’équipe étudie chaque
            candidature et te répond par e-mail.
          </Text>
        </View>
        <CreatorApplicationForm />
      </Screen>
    </KeyboardAvoidingView>
  );
}
