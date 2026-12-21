import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { colors } from '@seego/ui';
import { Sheet, Text } from '@/ui';
import { ArrowsLeftRightIcon, CalendarIcon, type AppIcon } from '@/ui/icons';

import type { PlaceAction, PlaceActions } from '../hooks/usePlaceActions';

const ACTIONS: { action: PlaceAction; label: string; hint: string; icon: AppIcon }[] = [
  {
    action: 'replace',
    label: 'Changer de lieu',
    hint: 'Une autre idée du même type',
    icon: ArrowsLeftRightIcon,
  },
  {
    action: 'move',
    label: 'Déplacer à un autre jour',
    hint: 'Il passe à la fin du jour choisi',
    icon: CalendarIcon,
  },
];

/** "Modifier" on a planned place: replace it or move it to another day. */
export function PlaceActionsSheet({ actions }: { actions: PlaceActions }) {
  // Keeps the title while the closing animation plays.
  const [title, setTitle] = useState(actions.place?.title);
  if (actions.place && actions.place.title !== title) setTitle(actions.place.title);

  return (
    <Sheet
      visible={actions.place !== null}
      onClose={actions.close}
      onDismiss={actions.dismissed}
      title={title}
    >
      <View className="gap-2">
        {ACTIONS.map(({ action, label, hint, icon: Icon }) => (
          <Pressable
            key={action}
            role="button"
            onPress={() => actions.pick(action)}
            className="min-h-[68px] flex-row items-center gap-3.5 rounded-field bg-surface px-4 py-3 active:opacity-80"
          >
            <Icon size={24} color={colors.brand} />
            <View className="flex-1">
              <Text variant="label" tone="brand">
                {label}
              </Text>
              <Text variant="caption">{hint}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}
