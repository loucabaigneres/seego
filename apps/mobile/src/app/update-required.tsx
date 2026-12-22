import { View } from 'react-native';

import { openStore } from '@/lib/app-update';
import { Button, Screen, Text, Wordmark } from '@/ui';
import { DownloadSimpleIcon } from '@/ui/icons';

/** Only reachable, and then the only reachable screen, once the API refuses this version of the app. */
export default function UpdateRequiredScreen() {
  return (
    <Screen contentClassName="justify-between">
      <Wordmark />
      <View className="gap-3">
        <Text variant="title">Mets Seego à jour</Text>
        <Text tone="muted">
          Ta version de l’app n’est plus prise en charge. Installe la dernière pour continuer : tes
          voyages t’attendent.
        </Text>
      </View>
      <Button label="Mettre à jour" icon={DownloadSimpleIcon} onPress={openStore} />
    </Screen>
  );
}
