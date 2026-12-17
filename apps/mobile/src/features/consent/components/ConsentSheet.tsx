import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { View } from 'react-native';

import { WEB_URL } from '@/env';
import { answerConsent, useConsent } from '@/lib/analytics';
import { Button, Sheet, Text } from '@/ui';

/**
 * Asks once for permission to measure the audience. Accepting and refusing are equally easy;
 * closing the sheet is not an answer, so nothing is measured and the question comes back at the
 * next launch.
 */
export function ConsentSheet() {
  const consent = useConsent();
  const [isDismissed, setIsDismissed] = useState(false);

  return (
    <Sheet
      visible={consent === 'pending' && !isDismissed}
      onClose={() => setIsDismissed(true)}
      title="On mesure l’audience, mais seulement si tu veux"
    >
      <View className="gap-5">
        <View className="gap-3">
          <Text tone="secondary">
            Savoir quels écrans servent et où ça coince nous aide à améliorer Seego. On ne transmet
            jamais ton nom, ton e-mail ni tes contraintes de santé.
          </Text>
          <Text tone="secondary">
            Si tu refuses, rien n’est mesuré et l’app marche pareil. Tu peux changer d’avis à tout
            moment depuis l’onglet Profil.
          </Text>
        </View>
        <View className="flex-row gap-3">
          <Button
            label="Refuser"
            variant="outline"
            onPress={() => answerConsent('denied')}
            className="flex-1"
          />
          <Button
            label="Accepter"
            onPress={() => answerConsent('granted')}
            className="flex-1"
          />
        </View>
        <Button
          label="Politique de confidentialité"
          variant="text"
          size="sm"
          onPress={() => void WebBrowser.openBrowserAsync(`${WEB_URL}/confidentialite`)}
        />
      </View>
    </Sheet>
  );
}
