import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { colors } from '@seego/ui';
import { cn, SCREEN_PADDING, Tag, Text } from '@/ui';
import { ImageIcon, PlayIcon } from '@/ui/icons';

import { formatDuration } from '../lib/media';
import type { PublicTrip } from '../lib/publicTrip';
import { MediaImage } from './MediaImage';
import { Video } from './Video';

type Media = PublicTrip['media'][number];

const mediaLabel = (media: Media, index: number) =>
  `${media.type === 'video' ? 'Vidéo' : 'Photo'} ${index + 1}`;

/** The media of a trip: one large, the others to pick below. */
export function TripGallery({ media }: { media: Media[] }) {
  const [index, setIndex] = useState(0);
  // Out of range after a refresh that lost some media.
  const current = media[index] ?? media[0];

  if (!current) {
    return (
      <View className="h-56 items-center justify-center bg-surface">
        <ImageIcon size={28} color={colors.ink.muted} />
      </View>
    );
  }
  return (
    <View className="gap-3">
      <View className="bg-ink" style={{ aspectRatio: 4 / 5 }}>
        <LargeMedia key={current.id} media={current} label={mediaLabel(current, index)} />
        <Tag
          label={`${index + 1} / ${media.length}`}
          tone="photo"
          className="pointer-events-none absolute right-4 top-4"
        />
      </View>
      {media.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: SCREEN_PADDING }}
        >
          {media.map((item, itemIndex) => (
            <Pressable
              key={item.id}
              role="button"
              aria-label={mediaLabel(item, itemIndex)}
              aria-selected={item === current}
              onPress={() => setIndex(itemIndex)}
              className={cn(
                'h-[100px] w-20 overflow-hidden rounded-xl border-[3px] bg-surface active:opacity-80',
                item === current ? 'border-brand' : 'border-transparent',
              )}
            >
              <MediaImage
                url={item.type === 'video' ? item.thumbnailUrl : item.url}
                style={{ flex: 1 }}
              />
              {item.type === 'video' && (
                <View className="absolute bottom-1 right-1 size-6 items-center justify-center rounded-full bg-scrim">
                  <PlayIcon size={12} weight="fill" color={colors.ink.inverse} />
                </View>
              )}
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

/** A photo, or a video's poster: its player only exists once it is tapped. */
function LargeMedia({ media, label }: { media: Media; label: string }) {
  const [isPlaying, setIsPlaying] = useState(false);

  if (isPlaying) return <Video url={media.url} playNow style={{ flex: 1 }} />;
  const isVideo = media.type === 'video';
  return (
    <>
      <MediaImage
        url={isVideo ? media.thumbnailUrl : media.url}
        label={isVideo ? undefined : label}
        style={{ flex: 1 }}
      />
      {isVideo && (
        <Pressable
          role="button"
          aria-label={`Lire : ${label}`}
          onPress={() => setIsPlaying(true)}
          className="absolute inset-0 items-center justify-center gap-2 active:opacity-80"
        >
          <View className="size-16 items-center justify-center rounded-full bg-background">
            <PlayIcon size={28} weight="fill" color={colors.brand} />
          </View>
          {media.durationMs && (
            <View className="rounded-full bg-scrim px-2.5 py-1">
              <Text variant="caption" tone="inverse">
                {formatDuration(media.durationMs)}
              </Text>
            </View>
          )}
        </Pressable>
      )}
    </>
  );
}
