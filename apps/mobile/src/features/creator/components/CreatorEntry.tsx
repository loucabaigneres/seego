import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { colors } from '@seego/ui';
import { Button, ErrorState, Text } from '@/ui';
import { CaretRightIcon, SparkleIcon } from '@/ui/icons';

import { useCreatorStatus } from '../hooks/useCreatorStatus';

/**
 * Bottom of the profile: a discreet way in for travel creators (the target is established
 * influencers, not every traveler), then the application's state, then the creator space.
 */
export function CreatorEntry() {
  const { status, data, retry } = useCreatorStatus();

  if (status === 'loading') return null;

  if (status === 'error') {
    return (
      <ErrorState
        title="Espace créateur indisponible"
        message="On n’arrive pas à charger ton statut créateur."
        onRetry={retry}
      />
    );
  }

  if (status === 'creator' && data?.profile) {
    return (
      <Pressable
        role="link"
        aria-label={`Espace créateur, @${data.profile.handle}`}
        onPress={() => router.push('/creator')}
        className="flex-row items-center gap-3 rounded-card bg-surface px-4 py-3.5 active:opacity-80"
      >
        <SparkleIcon size={24} color={colors.brand} />
        <View className="min-w-0 flex-1">
          <Text variant="label">Espace créateur</Text>
          <Text variant="caption" numberOfLines={1}>
            @{data.profile.handle}
          </Text>
        </View>
        <CaretRightIcon size={20} color={colors.brand} />
      </Pressable>
    );
  }

  if (status === 'pending') {
    return (
      <View className="gap-1 border-t border-line pt-4">
        <Text variant="label">Candidature créateur en cours d’examen</Text>
        <Text variant="caption">On revient vers toi par e-mail dès qu’on l’a étudiée.</Text>
      </View>
    );
  }

  if (status === 'rejected') {
    const reason = data?.application?.rejectionReason;
    return (
      <View className="gap-2 border-t border-line pt-4">
        <Text variant="label">Ta candidature créateur n’a pas été retenue</Text>
        {reason ? <Text variant="caption">Motif : {reason}</Text> : null}
        <Button
          label="Recandidater"
          variant="text"
          size="sm"
          className="self-start px-0"
          onPress={() => router.push('/creator/apply')}
        />
      </View>
    );
  }

  return (
    <View className="items-center border-t border-line pt-4">
      <Button
        label="Tu crées du contenu voyage ? Rejoins les créateurs"
        variant="ghost"
        size="sm"
        onPress={() => router.push('/creator/apply')}
      />
    </View>
  );
}
