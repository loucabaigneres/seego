import * as WebBrowser from 'expo-web-browser';

import { WEB_URL } from '@/env';
import { Button } from '@/ui';

/** The privacy policy lives on the web app; the App Store requires a way to it from here. */
export function PrivacyPolicyLink() {
  return (
    <Button
      label="Politique de confidentialité"
      variant="text"
      size="sm"
      onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/confidentialite`)}
    />
  );
}
