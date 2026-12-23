import { Image } from 'expo-image';
import { router } from 'expo-router';
import { View } from 'react-native';

import { pluralize } from '@/domain/date';
import type { RouterOutputs } from '@/lib/trpc';
import { Button, Card, ErrorState, LoadingState, Notice, ProgressBar, Text } from '@/ui';
import { PlusIcon } from '@/ui/icons';

import { useCreateCreatorTrip } from '../hooks/useCreateCreatorTrip';
import { useCreatorDrafts } from '../hooks/useCreatorDrafts';
import { WIZARD_STEPS } from '../lib/wizard';

type Draft = RouterOutputs['creatorTrip']['listDrafts'][number];
type CreatorProfile = NonNullable<RouterOutputs['creator']['myApplication']['profile']>;

const AVATAR_SIZE = 72;

/** Temporary creator space until the dashboard (T-954), with the drafts and the entry to the wizard. */
export function CreatorSpace({ profile, image }: { profile: CreatorProfile; image?: string | null }) {
  const avatar = profile.avatarUrl ?? image;
  const creation = useCreateCreatorTrip();

  return (
    <View className="gap-6">
      <View className="flex-row items-center gap-4">
        {avatar ? (
          <Image
            source={avatar}
            accessibilityIgnoresInvertColors
            style={{ width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2 }}
            contentFit="cover"
          />
        ) : (
          <View
            aria-hidden
            className="items-center justify-center rounded-full bg-brand"
            style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}
          >
            <Text variant="title" tone="accent">
              {profile.handle.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
        <View className="min-w-0 flex-1 gap-1">
          <Text variant="overline" tone="brand">
            Espace créateur
          </Text>
          <Text variant="section" role="heading" numberOfLines={1}>
            @{profile.handle}
          </Text>
        </View>
      </View>
      <Card className="gap-3">
        <Text variant="label">Publie ton premier voyage</Text>
        <Text variant="caption">
          Partage tes photos, tes vidéos et ton itinéraire avec la communauté Seego.
        </Text>
        <Button
          label="Créer un voyage"
          icon={PlusIcon}
          loading={creation.isPending}
          onPress={creation.create}
        />
        {creation.error && <Notice message={creation.error} />}
      </Card>
      <Drafts />
    </View>
  );
}

/** Nothing without a draft: the card above already invites to create a trip. */
function Drafts() {
  const { data, isError, refetch } = useCreatorDrafts();

  if (!data) {
    return isError ? (
      <ErrorState title="Brouillons indisponibles" onRetry={() => void refetch()} />
    ) : (
      <LoadingState />
    );
  }
  if (data.length === 0) return null;
  return (
    <View className="gap-3">
      <Text variant="section" role="heading">
        {data.length > 1 ? 'Brouillons' : 'Brouillon'}
      </Text>
      {data.map((draft) => (
        <DraftRow key={draft.id} draft={draft} />
      ))}
    </View>
  );
}

function DraftRow({ draft }: { draft: Draft }) {
  const title = draft.title ?? 'Voyage sans titre';
  return (
    <View className="flex-row items-center gap-3 rounded-card border border-line-strong px-4 py-3.5">
      <View className="min-w-0 flex-1 gap-1.5">
        <Text variant="label" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption">
          {pluralize(draft.durationDays, 'jour')} · Étape {draft.draftStep} sur {WIZARD_STEPS.length}{' '}
          · {WIZARD_STEPS[draft.draftStep - 1]}
        </Text>
        <ProgressBar value={draft.draftStep / WIZARD_STEPS.length} className="h-1.5" />
      </View>
      <Button
        label="Reprendre"
        aria-label={`Reprendre ${title}`}
        size="sm"
        onPress={() =>
          router.push({ pathname: '/creator/trip/[tripId]', params: { tripId: draft.id } })
        }
      />
    </View>
  );
}
