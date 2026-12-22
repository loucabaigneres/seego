import { View } from 'react-native';

import { colors } from '@seego/ui';
import { openStore } from '@/lib/app-update';
import { Button, IconButton, Text } from '@/ui';
import { DownloadSimpleIcon, XIcon } from '@/ui/icons';

import { useUpdateSuggestion } from '../hooks/useUpdateSuggestion';

/** "Nouvelle version disponible", closable: nobody is forced to update (see `update-required` for that). */
export function UpdateBanner() {
  const { isSuggested, dismiss } = useUpdateSuggestion();
  if (!isSuggested) return null;

  return (
    <View role="status" className="gap-3 rounded-card border border-brand/30 bg-background p-4">
      <View className="flex-row items-start gap-3">
        <DownloadSimpleIcon size={24} color={colors.brand} />
        <View className="flex-1 gap-0.5">
          <Text variant="label">Nouvelle version disponible</Text>
          <Text variant="caption">Mets Seego à jour pour profiter des nouveautés.</Text>
        </View>
        <IconButton label="Plus tard" icon={XIcon} onPress={dismiss} className="-m-2" />
      </View>
      <Button label="Mettre à jour" variant="outline" size="sm" onPress={openStore} />
    </View>
  );
}
