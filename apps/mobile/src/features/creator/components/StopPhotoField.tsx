import { Image } from 'expo-image';
import { Pressable, ScrollView, View } from 'react-native';

import { colors } from '@seego/ui';
import { cn, Notice, SCREEN_PADDING, Text } from '@/ui';
import { CheckIcon, PlusIcon } from '@/ui/icons';

import type { MediaUpload } from '../hooks/useMediaUpload';
import { MAX_MEDIA_PER_TRIP } from '../lib/media';
import { UploadTile, type ReadyMedia } from './MediaTiles';

const TILE = 104;

/** Optional photo of a stop: one of the trip's, or a new one that joins them. */
export function StopPhotoField({
  photos,
  mediaCount,
  selectedId,
  upload,
  onSelect,
}: {
  photos: ReadyMedia[];
  /** Photos and videos of the trip: a new photo counts towards its limit. */
  mediaCount: number;
  selectedId: string | null;
  upload: MediaUpload;
  onSelect: (mediaId: string | null) => void;
}) {
  const canImport = upload.items.length === 0 && mediaCount < MAX_MEDIA_PER_TRIP;

  return (
    <View className="gap-3">
      <View className="gap-1">
        <Text variant="label">Photo de l’étape (facultatif)</Text>
        <Text variant="caption">
          Choisis une photo de ton voyage ou importe-en une : elle rejoint tes médias ({mediaCount}{' '}
          sur {MAX_MEDIA_PER_TRIP}).
        </Text>
      </View>
      {upload.refusals.map((message) => (
        <Notice key={message} message={message} />
      ))}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -SCREEN_PADDING }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: SCREEN_PADDING }}
      >
        {canImport && (
          <Pressable
            role="button"
            aria-label="Importer une photo"
            onPress={() => void upload.pick({ onePhoto: true })}
            className="items-center justify-center rounded-xl border border-dashed border-line-strong active:opacity-80"
            style={{ width: TILE, height: TILE }}
          >
            <PlusIcon size={24} color={colors.brand} />
          </Pressable>
        )}
        {upload.items.map((item) => (
          <UploadTile
            key={item.id}
            item={item}
            size={TILE}
            onRetry={() => upload.retry(item.id)}
            onCancel={() => upload.cancel(item.id)}
          />
        ))}
        {photos.map((photo, index) => {
          const selected = photo.id === selectedId;
          return (
            <Pressable
              key={photo.id}
              role="checkbox"
              aria-checked={selected}
              aria-label={`Photo ${index + 1} du voyage`}
              onPress={() => onSelect(selected ? null : photo.id)}
              className={cn(
                'overflow-hidden rounded-xl border-[3px] bg-surface active:opacity-80',
                selected ? 'border-brand' : 'border-transparent',
              )}
              style={{ width: TILE, height: TILE }}
            >
              <Image
                source={photo.url}
                accessibilityIgnoresInvertColors
                contentFit="cover"
                style={{ flex: 1 }}
              />
              {selected && (
                <View className="absolute right-1.5 top-1.5 size-6 items-center justify-center rounded-full bg-brand">
                  <CheckIcon size={14} weight="bold" color={colors.accent} />
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
