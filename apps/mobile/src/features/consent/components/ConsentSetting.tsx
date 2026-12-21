import { Switch, View } from 'react-native';

import { colors } from '@seego/ui';
import { analyticsEnabled, answerConsent, useConsent } from '@/lib/analytics';
import { Text } from '@/ui';

/** Turns audience measurement on or off at any time, signed in or not. */
export function ConsentSetting() {
  const consent = useConsent();
  if (!analyticsEnabled) return null;

  return (
    <View className="flex-row items-center gap-4 rounded-card bg-surface p-4">
      <View className="flex-1 gap-0.5">
        <Text variant="label">Mesure d’audience</Text>
        <Text variant="caption">Aide-nous à améliorer l’app en partageant ton utilisation.</Text>
      </View>
      <Switch
        aria-label="Mesure d’audience"
        value={consent === 'granted'}
        disabled={consent === 'loading'}
        onValueChange={(isOn) => answerConsent(isOn ? 'granted' : 'denied')}
        trackColor={{ true: colors.brand, false: colors.line.strong }}
        thumbColor={colors.background}
      />
    </View>
  );
}
