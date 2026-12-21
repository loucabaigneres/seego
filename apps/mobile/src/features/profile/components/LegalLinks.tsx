import * as WebBrowser from 'expo-web-browser';
import { View } from 'react-native';

import { WEB_URL } from '@/env';
import { Button } from '@/ui';

/**
 * The privacy policy and the legal notice live on the web app. The App Store requires a way to
 * the privacy policy from here, and the legal notice must be easy to reach from the app too.
 */
export function LegalLinks() {
  return (
    <View className="flex-row flex-wrap justify-center">
      <Button
        label="Politique de confidentialité"
        variant="text"
        size="sm"
        onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/confidentialite`)}
      />
      <Button
        label="Mentions légales"
        variant="text"
        size="sm"
        onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/mentions-legales`)}
      />
    </View>
  );
}
