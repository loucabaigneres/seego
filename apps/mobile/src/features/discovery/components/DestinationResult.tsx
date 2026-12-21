import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { countryFlag } from '@/domain/place';
import { colors } from '@seego/ui';
import { cn, IconButton, PhotoScrim, Skeleton, Text } from '@/ui';
import { CaretDownIcon, ImageIcon, XIcon } from '@/ui/icons';

import {
  relaxedSentence,
  undecidedSentence,
  type Destination,
  type DestinationResult as Result,
} from '../lib/recommendation';
import { LikedPlacesThumbnails } from './LikedPlacesThumbnails';

export interface SummaryState {
  text: string | null;
  hasFailed: boolean;
  retry: () => unknown;
}

export interface DestinationResultProps {
  result: Result;
  destinations: Destination[];
  selected: Destination;
  summary: SummaryState;
  onSelect: (cityId: number) => void;
  onClose: () => void;
  /** "Pas cette ville": the selected city leaves the session. */
  onReject: () => void;
  isRejecting: boolean;
}

/** Scrollable body of the result once destinations are found, on the vino sheet. */
export function DestinationResult({
  result,
  destinations,
  selected,
  summary,
  onSelect,
  onClose,
  onReject,
  isRejecting,
}: DestinationResultProps) {
  const isUndecided = result.status === 'undecided';
  const isFirst = selected.cityId === destinations[0]?.cityId && !isUndecided;
  const relaxed = relaxedSentence(result.relaxed);
  const country = [countryFlag(selected.country), selected.country].filter(Boolean).join(' ');

  const scrollRef = useRef<ScrollViewInstance>(null);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [detailsY, setDetailsY] = useState(0);
  const [hasScrolled, setHasScrolled] = useState(false);
  // The details sit below the buttons: hint at them until the user scrolls.
  const showHint = !hasScrolled && contentHeight > viewportHeight + 1;

  return (
    <View className="flex-1">
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerClassName="gap-6 px-6 pb-6"
        scrollEventThrottle={100}
        onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
        onContentSizeChange={(_, height) => setContentHeight(height)}
        onScroll={(event) => {
          if (event.nativeEvent.contentOffset.y > 16) setHasScrolled(true);
        }}
      >
        <IconButton
          variant="scrim"
          label="Fermer"
          icon={XIcon}
          onPress={onClose}
          className="self-end"
        />

        {/* Polaroid of the city, over a tilted pesca print. Fixed size: its text ignores the system text size. */}
        <View className="-mt-6 h-48 w-44 self-center">
          <View className="absolute inset-x-2 inset-y-1.5 rotate-6 rounded-md bg-accent" />
          <View className="flex-1 -rotate-[4deg] gap-2.5 rounded-md bg-background p-2.5">
            <View className="flex-1 items-center justify-center overflow-hidden bg-ink">
              {selected.heroImage ? (
                <Image
                  source={selected.heroImage}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
              ) : (
                <ImageIcon size={40} color={colors.ink.muted} />
              )}
            </View>
            <View className="flex-row items-baseline justify-between gap-2 px-1">
              <Text
                tone="brand"
                numberOfLines={1}
                allowFontScaling={false}
                className="flex-1 font-display text-[22px] leading-6 android:pb-1.5"
              >
                {selected.city}
              </Text>
              {country ? (
                <Text
                  variant="caption"
                  numberOfLines={1}
                  allowFontScaling={false}
                  className="text-[10px] tracking-[1.4px]"
                >
                  {country}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        <View className="gap-1.5">
          <Text variant="overline" tone="accent">
            {isFirst ? 'Ta destination idéale' : isUndecided ? 'Une piste' : 'Une autre piste'}
          </Text>
          <Text
            variant="title"
            tone="inverse"
            role="heading"
            className="text-[44px] leading-[46px]"
          >
            {isFirst ? 'C’est un\nmatch.' : `Cap sur\n${selected.city} ?`}
          </Text>
        </View>

        {isUndecided && (
          <Text tone="inverse" className="opacity-90">
            {undecidedSentence(result.toConfirm)}
          </Text>
        )}

        {destinations.length > 1 && (
          <View role="radiogroup" aria-label="Choisis ta destination" className="flex-row gap-2">
            {destinations.map((destination, index) => {
              const isSelected = destination.cityId === selected.cityId;
              return (
                <Pressable
                  key={destination.cityId}
                  role="radio"
                  aria-checked={isSelected}
                  onPress={() => onSelect(destination.cityId)}
                  className={cn(
                    'flex-1 gap-0.5 rounded-card border px-3 py-2.5 active:opacity-80',
                    isSelected ? 'border-accent bg-accent' : 'border-accent/45',
                  )}
                >
                  <Text
                    variant="caption"
                    tone={isSelected ? 'brand' : 'accent'}
                    className="text-[11px]"
                  >
                    {index === 0 && !isUndecided ? 'Le meilleur choix' : `Piste ${index + 1}`}
                  </Text>
                  <Text
                    variant="label"
                    tone={isSelected ? 'brand' : 'accent'}
                    numberOfLines={1}
                    className="text-control"
                  >
                    {destination.city}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Pressable
          role="button"
          onPress={onReject}
          disabled={isRejecting}
          hitSlop={8}
          className={cn('self-end active:opacity-80', isRejecting && 'opacity-50')}
        >
          <Text variant="label" tone="accent" className="text-control underline">
            {isRejecting ? 'Un instant…' : `Pas ${selected.city}, merci`}
          </Text>
        </Pressable>

        <View className="gap-2.5" onLayout={(event) => setDetailsY(event.nativeEvent.layout.y)}>
          <Text variant="overline" tone="accent" className="opacity-80">
            Pourquoi {selected.city}
          </Text>
          <SummaryText summary={summary} />
        </View>

        {selected.likedHere.length > 0 && (
          <View className="gap-2.5">
            <Text variant="overline" tone="accent" className="opacity-80">
              Tes coups de cœur à {selected.city}
            </Text>
            <LikedPlacesThumbnails places={selected.likedHere} />
          </View>
        )}

        {selected.suggested.length > 0 && (
          <View className="gap-2.5">
            <Text variant="overline" tone="accent" className="opacity-80">
              Aussi pour toi sur place
            </Text>
            <LikedPlacesThumbnails places={selected.suggested} />
          </View>
        )}

        {relaxed && (
          <Text variant="caption" tone="inverse" className="opacity-75">
            {relaxed}
          </Text>
        )}
      </ScrollView>
      {showHint && (
        <>
          <PhotoScrim edge="bottom" color={colors.brand} className="h-24" />
          <Pressable
            role="button"
            onPress={() => scrollRef.current?.scrollTo({ y: detailsY })}
            className="absolute bottom-2 flex-row items-center gap-1.5 self-center rounded-full border border-accent/45 bg-brand px-4 py-2 active:opacity-80"
          >
            <Text tone="accent" className="font-sans-medium text-[14px]">
              Pourquoi {selected.city} ?
            </Text>
            <CaretDownIcon size={16} color={colors.accent} />
          </Pressable>
        </>
      )}
    </View>
  );
}

/** Widths of the lines standing for the paragraph while it is written. */
const SKELETON_LINES = ['w-full', 'w-full', 'w-11/12', 'w-3/5'];

/** The AI paragraph, a skeleton while it is written, or a way to ask for it again. */
function SummaryText({ summary }: { summary: SummaryState }) {
  if (summary.text) return <Text tone="inverse">{summary.text}</Text>;
  if (summary.hasFailed) {
    return (
      <Pressable role="button" onPress={summary.retry} className="active:opacity-80">
        <Text tone="inverse" className="opacity-75">
          Impossible d’écrire ce texte pour le moment. <Text tone="accent">Réessayer</Text>
        </Text>
      </Pressable>
    );
  }
  return (
    <View className="gap-2.5 pt-1" aria-label="Rédaction en cours">
      {SKELETON_LINES.map((width, index) => (
        <Skeleton key={index} className={cn('h-3.5 rounded-full bg-accent/20', width)} />
      ))}
    </View>
  );
}
