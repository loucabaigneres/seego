import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { formatDate } from '@/domain/date';
import { categoryMeta } from '@/domain/place';
import { daySummary, inPlanningOrder } from '@/domain/trip';
import { cn, Text } from '@/ui';
import { PencilSimpleIcon, PlusIcon } from '@/ui/icons';

import type { DayEdit } from '../hooks/usePlanningDraft';
import type { TripActivity, TripDay } from '../hooks/useTrip';
import { ActivityRow } from './ActivityRow';
import { CategoryIcon } from './category-icons';
import { EditControls } from './EditControls';
import { PillButton } from './PillButton';

export interface DayTimelineProps {
  day: TripDay;
  /** Edit mode: `day` is a draft day, already in its edited order. */
  edit?: { day: DayEdit; canChangeDay: boolean; changedIds: Set<string> };
  /** Outside edit mode: "Modifier" on the place at that step (replace or move it). */
  onEditPlace?: (activity: TripActivity, step: number) => void;
  /** Outside edit mode: a tap on the place at that step opens its details. */
  onOpenPlace?: (activity: TripActivity, step: number) => void;
  /** Outside edit mode: "Ajouter un lieu" under the day's last step. */
  onAdd?: () => void;
  /** "Modifier" next to the day's title: starts editing the whole planning. */
  onEdit?: () => void;
}

/** One itinerary day as a vertical route: numbered stops joined by a line. */
export function DayTimeline({
  day,
  edit,
  onEditPlace,
  onOpenPlace,
  onAdd,
  onEdit,
}: DayTimelineProps) {
  const activities = edit ? day.activities : inPlanningOrder(day.activities);
  const date = formatDate(day.targetDate, 'long');
  const summary = daySummary(day.activities);

  return (
    <View className="gap-4">
      <View className="flex-row items-end justify-between gap-3">
        <View className="flex-1 gap-0.5">
          <Text variant="section" role="heading">
            Jour {day.dayIndex}
            {date !== '' && <Text variant="section" tone="muted">{` · ${date}`}</Text>}
          </Text>
          {summary !== '' && <Text variant="caption">{summary}</Text>}
        </View>
        {onEdit && <PillButton label="Modifier" icon={PencilSimpleIcon} onPress={onEdit} />}
      </View>

      {activities.length === 0 ? (
        <Text variant="caption" className="rounded-field bg-surface px-4 py-3">
          Aucune activité ce jour.
        </Text>
      ) : edit ? (
        <View className="gap-2.5">
          {activities.map((activity, index) => (
            <EditRow
              key={activity.id}
              activity={activity}
              step={index + 1}
              changed={edit.changedIds.has(activity.id)}
            >
              <EditControls
                activity={activity}
                isFirst={index === 0}
                isLast={index === activities.length - 1}
                canChangeDay={edit.canChangeDay}
                edit={edit.day}
              />
            </EditRow>
          ))}
        </View>
      ) : (
        <View>
          {activities.map((activity, index) => {
            const isLast = index === activities.length - 1;
            return (
              <View key={activity.id} className="flex-row gap-3">
                <View className="w-6 items-center pt-3">
                  <StepDot step={index + 1} />
                  {!isLast && <View className="mt-1.5 w-px flex-1 bg-line-strong opacity-50" />}
                </View>
                <View className={cn('flex-1', !isLast && 'pb-3.5')}>
                  <ActivityRow
                    activity={activity}
                    onEdit={onEditPlace && (() => onEditPlace(activity, index + 1))}
                    onOpen={onOpenPlace && (() => onOpenPlace(activity, index + 1))}
                  />
                </View>
              </View>
            );
          })}
        </View>
      )}

      {onAdd && <PillButton label="Ajouter un lieu" icon={PlusIcon} onPress={onAdd} />}
    </View>
  );
}

interface EditRowProps {
  activity: TripActivity;
  step: number;
  /** Moved since the last save: albicocca tint and a "Déplacé" badge. */
  changed: boolean;
  children: ReactNode;
}

function EditRow({ activity, step, changed, children }: EditRowProps) {
  const meta = categoryMeta(activity.category);

  return (
    <View
      className={cn(
        // The border is always there, so highlighting a row does not shift its content.
        'gap-2.5 rounded-field border-[1.5px] px-3.5 py-3',
        changed ? 'border-cta bg-cta/20' : 'border-transparent bg-surface',
      )}
    >
      <View className="flex-row items-center gap-2.5">
        <StepDot step={step} />
        <View
          className="size-10 items-center justify-center overflow-hidden rounded-lg"
          style={{ backgroundColor: meta.colors.fill }}
        >
          {activity.mainMediaUrl ? (
            <Image
              source={activity.mainMediaUrl}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
            />
          ) : (
            <CategoryIcon category={activity.category} size={20} color={meta.colors.ink} />
          )}
        </View>
        <View className="flex-1">
          <Text variant="label" numberOfLines={2}>
            {activity.title}
          </Text>
          <View className="flex-row items-center gap-2">
            <Text variant="caption">{meta.label}</Text>
            {changed && (
              <Text className="rounded-full bg-cta px-2 font-sans-semibold text-caption text-ink">
                Déplacé
              </Text>
            )}
          </View>
        </View>
      </View>
      <View className="pl-8">{children}</View>
    </View>
  );
}

/** Small vino disc with the step number, as on the map pins. */
function StepDot({ step }: { step: number }) {
  return (
    <View className="size-6 items-center justify-center rounded-full bg-brand">
      <Text className="font-sans-semibold text-[12px] leading-4 text-accent">{step}</Text>
    </View>
  );
}
