import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { colors } from '@seego/ui';
import { cn, IconButton, ProgressBar, Text } from '@/ui';
import { ArrowLeftIcon, CompassIcon } from '@/ui/icons';

import { progressLabel } from '../lib/recommendation';

export function leaveDeck() {
  // Opened from a link, the deck has nothing to go back to.
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export interface DeckHeaderProps {
  /** How far the model is from a sure destination, between 0 and 1. */
  progress: number;
  ready: boolean;
  likeCount: number;
  /** Absent while the deck loads: the button stays disabled. */
  onShowResult?: () => void;
}

export function DeckHeader({ progress, ready, likeCount, onShowResult }: DeckHeaderProps) {
  const isResultDisabled = !onShowResult || likeCount === 0;
  const value = ready ? 1 : Math.min(Math.max(progress, 0), 1);

  return (
    <View className="flex-row items-center gap-3">
      {/* The swipe-back gesture is off on this screen (it would fight the cards): keep a way out. */}
      <IconButton
        label="Quitter la découverte"
        icon={ArrowLeftIcon}
        onPress={leaveDeck}
        className="-ml-2"
      />

      <View
        className="flex-1 gap-2"
        role="progressbar"
        aria-label="Recherche de ta destination"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
      >
        <Text variant="label" className="text-control">
          {progressLabel(value, ready)}
        </Text>
        <ProgressBar value={value} className="h-1.5" />
      </View>

      {/* Icon only: a labelled pill squeezes the progress label onto two lines. */}
      <Pressable
        role="button"
        aria-label="Ma destination"
        aria-disabled={isResultDisabled}
        disabled={isResultDisabled}
        onPress={onShowResult}
        hitSlop={4}
        className={cn(
          'size-11 items-center justify-center rounded-full active:opacity-80',
          ready ? 'bg-brand' : 'border-[1.5px] border-brand',
          isResultDisabled && 'opacity-40',
        )}
      >
        <CompassIcon
          size={20}
          weight={ready ? 'fill' : 'regular'}
          color={ready ? colors.ink.inverse : colors.brand}
        />
      </Pressable>
    </View>
  );
}
