import { useState } from 'react';
import { useWindowDimensions, View, type ScrollView } from 'react-native';
import type { AnimatedRef } from 'react-native-reanimated';
import Sortable from 'react-native-sortables';

import { Button, EmptyState, Notice, SCREEN_PADDING, Text } from '@/ui';
import { ImageIcon } from '@/ui/icons';

import type { CreatorTripDraft } from '../hooks/useCreatorTripDraft';
import type { MediaUpload } from '../hooks/useMediaUpload';
import { MAX_MEDIA_PER_TRIP, moveId } from '../lib/media';
import { MediaPreview } from './MediaPreview';
import { ReadyTile, UploadTile, type ReadyMedia } from './MediaTiles';

const GAP = 8;

/** Wizard step « 1 · Médias »: import from the gallery, drag to order, the first is the cover. */
export function MediaStep({
  draft,
  upload,
  scrollableRef,
}: {
  draft: CreatorTripDraft;
  upload: MediaUpload;
  /** The screen's scroll view: the grid scrolls it while a media is dragged to an edge. */
  scrollableRef?: AnimatedRef<ScrollView>;
}) {
  const [previewed, setPreviewed] = useState<ReadyMedia | null>(null);
  const { width } = useWindowDimensions();
  const tile = Math.floor((width - 2 * SCREEN_PADDING - 2 * GAP) / 3);

  const ids = draft.media.map((m) => m.id);
  const count = draft.media.length + upload.items.length;

  return (
    <View className="gap-5">
      <View className="gap-2">
        <Text variant="title" role="heading">
          Tes photos et vidéos
        </Text>
        <Text tone="muted">
          Jusqu’à {MAX_MEDIA_PER_TRIP} médias, dont 5 vidéos d’une minute maximum. Reste appuyé sur
          un média pour le déplacer : le premier sert de couverture.
        </Text>
      </View>

      <Button
        label="Importer depuis ma galerie"
        icon={ImageIcon}
        disabled={count >= MAX_MEDIA_PER_TRIP}
        onPress={() => void upload.pick()}
      />
      <Text variant="caption">
        {count} sur {MAX_MEDIA_PER_TRIP}
      </Text>

      {upload.refusals.map((message) => (
        <Notice key={message} message={message} />
      ))}
      {draft.error && <Notice message={draft.error} />}

      {count === 0 ? (
        <EmptyState
          icon={ImageIcon}
          title="Aucun média pour l’instant"
          description="Importe les plus belles images de ton voyage."
        />
      ) : (
        <View style={{ gap: GAP }}>
          <Sortable.Grid
            data={draft.media}
            keyExtractor={(media) => media.id}
            columns={3}
            rowGap={GAP}
            columnGap={GAP}
            activeItemScale={1.05}
            activeItemShadowOpacity={0} // charte: no shadows
            scrollableRef={scrollableRef}
            onDragEnd={({ data }) => draft.setOrder(data.map((media) => media.id))}
            renderItem={({ item }) => (
              <ReadyTile
                media={item}
                size={tile}
                onPress={() => setPreviewed(item)}
                onMove={(step) => draft.setOrder(moveId(ids, item.id, step))}
              />
            )}
          />
          {upload.items.length > 0 && (
            <View className="flex-row flex-wrap" style={{ gap: GAP }}>
              {upload.items.map((item) => (
                <UploadTile
                  key={item.id}
                  item={item}
                  size={tile}
                  onRetry={() => upload.retry(item.id)}
                  onCancel={() => upload.cancel(item.id)}
                />
              ))}
            </View>
          )}
        </View>
      )}

      <MediaPreview
        media={previewed}
        onClose={() => setPreviewed(null)}
        onMakeCover={draft.makeCover}
        onRemove={draft.removeMedia}
      />
    </View>
  );
}
