import { Pressable, View, type ScrollView } from 'react-native';
import type { AnimatedRef } from 'react-native-reanimated';
import Sortable from 'react-native-sortables';

import { pluralize } from '@/domain/date';
import { categoryColors, colors } from '@seego/ui';
import { IconButton, Text } from '@/ui';
import { CaretDownIcon, CaretUpIcon, DotsSixVerticalIcon, PencilSimpleIcon, PlusIcon } from '@/ui/icons';

import { dayLabel } from '../lib/itinerary';
import { moveId } from '../lib/media';
import type { TripDay, TripStop } from '../lib/stopForm';
import { STOP_TYPES } from './stop-types';

/** A foldable day: its title, its stops to drag by their handle, and a button to add one. */
export function DayCard({
  day,
  isOpen,
  onToggle,
  onRename,
  onAddStop,
  onEditStop,
  onReorder,
  scrollableRef,
}: {
  day: TripDay;
  isOpen: boolean;
  onToggle: () => void;
  onRename: () => void;
  onAddStop: () => void;
  onEditStop: (stopId: string) => void;
  onReorder: (stopIds: string[]) => void;
  scrollableRef: AnimatedRef<ScrollView>;
}) {
  const ids = day.stops.map((stop) => stop.id);
  const Caret = isOpen ? CaretUpIcon : CaretDownIcon;
  const count = day.stops.length ? pluralize(day.stops.length, 'étape') : 'Aucune étape';

  return (
    <View className="overflow-hidden rounded-card bg-surface">
      <View className="flex-row items-center pr-2">
        <Pressable
          role="button"
          aria-expanded={isOpen}
          aria-label={`${dayLabel(day)}, ${count}`}
          onPress={onToggle}
          className="min-h-16 flex-1 flex-row items-center gap-3 py-3 pl-4 active:opacity-80"
        >
          <View className="size-9 items-center justify-center rounded-full bg-brand">
            <Text variant="caption" className="font-sans-semibold text-accent">
              J{day.dayNumber}
            </Text>
          </View>
          <View className="flex-1">
            <Text variant="label" numberOfLines={2}>
              {day.title ?? `Jour ${day.dayNumber}`}
            </Text>
            <Text variant="caption">{count}</Text>
          </View>
          <Caret size={20} color={colors.brand} />
        </Pressable>
        <IconButton
          label={`Nommer le jour ${day.dayNumber}`}
          icon={PencilSimpleIcon}
          onPress={onRename}
        />
      </View>

      {isOpen && (
        <View className="gap-2 px-4 pb-4">
          <Sortable.Grid
            data={day.stops}
            keyExtractor={(stop) => stop.id}
            columns={1}
            rowGap={8}
            customHandle
            activeItemScale={1.02}
            activeItemShadowOpacity={0} // charte: no shadows
            overDrag="vertical"
            scrollableRef={scrollableRef}
            onDragEnd={({ data }) => onReorder(data.map((stop) => stop.id))}
            renderItem={({ item }) => (
              <StopRow
                stop={item}
                onPress={() => onEditStop(item.id)}
                onMove={(step) => onReorder(moveId(ids, item.id, step))}
              />
            )}
          />
          <Pressable
            role="button"
            onPress={onAddStop}
            className="min-h-12 flex-row items-center justify-center gap-2 rounded-field border border-dashed border-line-strong active:opacity-80"
          >
            <PlusIcon size={18} color={colors.brand} />
            <Text variant="label" tone="brand">
              Ajouter une étape
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

/**
 * Tap to edit, drag by the handle. Screen readers can't drag: they get « Déplacer avant /
 * après » actions instead.
 */
function StopRow({
  stop,
  onPress,
  onMove,
}: {
  stop: TripStop;
  onPress: () => void;
  onMove: (step: -1 | 1) => void;
}) {
  const { label } = STOP_TYPES[stop.type];
  const { fill, ink } = categoryColors[stop.type];
  return (
    <View className="flex-row items-center rounded-field bg-background">
      <Sortable.Handle>
        <View aria-hidden className="h-14 w-10 items-center justify-center">
          <DotsSixVerticalIcon size={20} color={colors.ink.muted} />
        </View>
      </Sortable.Handle>
      <Pressable
        role="button"
        aria-label={[stop.name, label, stop.startTime].filter(Boolean).join(', ')}
        accessibilityHint="Ouvre l’étape pour la modifier."
        accessibilityActions={[
          { name: 'before', label: 'Déplacer avant' },
          { name: 'after', label: 'Déplacer après' },
        ]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'before') onMove(-1);
          if (nativeEvent.actionName === 'after') onMove(1);
        }}
        onPress={onPress}
        className="flex-1 flex-row items-center gap-3 py-2.5 pr-4 active:opacity-80"
      >
        <View className="flex-1 gap-1">
          <Text variant="label" numberOfLines={2}>
            {stop.name}
          </Text>
          <View className="flex-row items-center gap-2">
            <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: fill }}>
              <Text variant="caption" className="font-sans-semibold" style={{ color: ink }}>
                {label}
              </Text>
            </View>
            {stop.startTime && <Text variant="caption">{stop.startTime}</Text>}
          </View>
        </View>
        <PencilSimpleIcon size={18} color={colors.brand} />
      </Pressable>
    </View>
  );
}
