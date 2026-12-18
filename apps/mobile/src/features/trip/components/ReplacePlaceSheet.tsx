import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { categoryMeta, formatDistance } from '@/domain/place';
import { colors } from '@seego/ui';
import {
  Button,
  cn,
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
  SearchField,
  SegmentedControl,
  Sheet,
  Text,
  type Segment,
} from '@/ui';
import { CheckCircleIcon, CompassIcon, HeartIcon, MagnifyingGlassIcon, PlusIcon } from '@/ui/icons';

import type {
  AddCategory,
  CandidateSource,
  PlaceTarget,
  ReplacementCandidate,
  ReplacePlace,
} from '../hooks/useReplacePlace';
import { stepLabel } from '../lib/steps';
import { CategoryIcon } from './category-icons';

const SOURCES: readonly Segment<CandidateSource>[] = [
  { value: 'catalog', label: 'Sélection Seego' },
  { value: 'mine', label: 'Mes adresses' },
];

const CATEGORIES: readonly Segment<AddCategory>[] = [
  { value: 'activité', label: 'Activité' },
  { value: 'restaurant', label: 'Restaurant' },
];

/** Overline, title and subtitle of the sheet. */
function heading(target: PlaceTarget | null) {
  if (target?.kind === 'add') {
    return {
      overline: `Ajouter au jour ${target.day.dayIndex}`,
      title: 'Une nouvelle idée ?',
      subtitle: 'Le lieu s’ajoute à la fin de la journée.',
    };
  }
  return {
    overline: `Remplacer l’étape ${stepLabel(target?.step ?? 1)}`,
    title: 'Une autre idée ?',
    subtitle: `À la place de ${target?.place.title ?? ''}`,
  };
}

/** Places that can replace one of the planning, or be added to a day: pick one, then confirm. */
export function ReplacePlaceSheet({ replace }: { replace: ReplacePlace }) {
  // Keeps the title while the closing animation plays.
  const [target, setTarget] = useState(replace.target);
  if (replace.target && replace.target !== target) setTarget(replace.target);
  const { candidates, selected } = replace;
  const isAdding = target?.kind === 'add';
  const text = heading(target);

  return (
    // Fixed height: the sheet keeps its size from the spinner to the list instead of jumping.
    <Sheet visible={replace.target !== null} onClose={replace.close} className="h-[85%] px-0">
      <View className="gap-4 px-6 pb-3">
        <View className="gap-1">
          <Text variant="overline" tone="brand">
            {text.overline}
          </Text>
          <Text variant="title" role="heading">
            {text.title}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            {text.subtitle}
          </Text>
        </View>
        {isAdding && (
          <SegmentedControl
            segments={CATEGORIES}
            value={replace.category}
            onChange={replace.setCategory}
          />
        )}
        <SearchField
          value={replace.query}
          onChangeText={replace.setQuery}
          placeholder="Rechercher par nom"
          className="rounded-field border-0 bg-surface"
        />
        <SegmentedControl segments={SOURCES} value={replace.source} onChange={replace.setSource} />
        {replace.source === 'mine' && (
          // The sheet steps aside while the import screen is open and comes back after.
          <Button
            label="Importer une vidéo"
            variant="text"
            size="sm"
            icon={PlusIcon}
            onPress={() => router.push('/inspiration/import')}
            className="self-start px-0"
          />
        )}
      </View>

      <View className="flex-1">
        {candidates.isLoading ? (
          <LoadingState label="Recherche de propositions…" />
        ) : candidates.isError ? (
          <ErrorState title="Impossible de charger les propositions" onRetry={candidates.retry} />
        ) : !candidates.data?.length ? (
          replace.query.trim() ? (
            <EmptyState
              icon={MagnifyingGlassIcon}
              title="Aucun résultat"
              description={`Aucun lieu ne correspond à « ${replace.query.trim()} ».`}
            />
          ) : replace.source === 'mine' ? (
            <EmptyState
              icon={HeartIcon}
              title="Aucune adresse à toi"
              description="Les lieux que tu importes depuis tes inspirations apparaîtront ici."
            />
          ) : (
            <EmptyState
              icon={CompassIcon}
              title={isAdding ? 'Aucune proposition' : 'Aucune autre proposition'}
              description={
                isAdding
                  ? 'On n’a plus de lieu de ce type à te proposer pour cette destination.'
                  : 'On n’a pas d’autre lieu de ce type pour cette destination.'
              }
            />
          )
        ) : (
          <ScrollView
            role="radiogroup"
            aria-label="Propositions"
            contentContainerClassName="gap-2 px-6 py-2"
            keyboardShouldPersistTaps="handled"
          >
            {candidates.data.map((candidate) => (
              <CandidateOption
                key={candidate.id}
                candidate={candidate}
                selected={candidate.id === selected?.id}
                disabled={replace.isSaving}
                distanceFrom={isAdding ? 'de ta journée' : 'du lieu actuel'}
                onPress={() => replace.select(candidate.id)}
              />
            ))}
          </ScrollView>
        )}
      </View>

      <View className="gap-2 px-6 pt-3">
        {replace.errorMessage && <Notice message={replace.errorMessage} />}
        <Button
          label={
            !selected
              ? 'Choisis un lieu'
              : isAdding
                ? `Ajouter ${selected.title}`
                : `Remplacer par ${selected.title}`
          }
          loading={replace.isSaving}
          disabled={!selected}
          onPress={replace.confirm}
        />
      </View>
    </Sheet>
  );
}

interface CandidateOptionProps {
  candidate: ReplacementCandidate;
  selected: boolean;
  disabled: boolean;
  /** "du lieu actuel": what the distance is measured from. */
  distanceFrom: string;
  onPress: () => void;
}

function CandidateOption({
  candidate,
  selected,
  disabled,
  distanceFrom,
  onPress,
}: CandidateOptionProps) {
  const meta = categoryMeta(candidate.category);
  const details = [
    candidate.suggested && 'Suggéré',
    meta.label,
    candidate.price,
    candidate.distanceKm != null && `à ${formatDistance(candidate.distanceKm)} ${distanceFrom}`,
  ].filter(Boolean);

  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        // The border is always there, so selecting does not shift the content.
        'flex-row items-center gap-3 rounded-field border-[1.5px] p-2.5 active:opacity-80',
        selected ? 'border-brand bg-background' : 'border-transparent bg-surface',
      )}
    >
      <View
        className="size-14 items-center justify-center overflow-hidden rounded-xl"
        style={{ backgroundColor: meta.colors.fill }}
      >
        {candidate.mainMediaUrl ? (
          <Image
            source={candidate.mainMediaUrl}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
        ) : (
          <CategoryIcon category={candidate.category} size={24} color={meta.colors.ink} />
        )}
      </View>

      <View className="flex-1">
        <Text variant="label">{candidate.title}</Text>
        <Text variant="caption">{details.join(' · ')}</Text>
      </View>

      {selected ? (
        <CheckCircleIcon size={24} weight="fill" color={colors.brand} />
      ) : (
        <View className="size-[22px] rounded-full border-[1.5px] border-line-strong" />
      )}
    </Pressable>
  );
}
