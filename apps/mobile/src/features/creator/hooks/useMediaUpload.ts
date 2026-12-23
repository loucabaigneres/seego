import { TRPCClientError } from '@trpc/client';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import {
  backgroundUpload,
  createVideoThumbnail,
  getFileSize,
  getImageMetaData,
  getVideoMetaData,
  Image as ImageCompressor,
  UploadType,
  Video as VideoCompressor,
} from 'react-native-compressor';

import { trpcClient } from '@/lib/trpc';

import { MAX_BYTES, MAX_MEDIA_PER_TRIP, selectAssets, type MediaType } from '../lib/media';

/** A media on its way: compressed on the phone, then sent straight to the bucket. */
export type UploadItem = {
  id: string;
  type: MediaType;
  /** Local photo to show while it uploads; videos show an icon. */
  previewUri: string | null;
  status: 'preparing' | 'uploading' | 'error';
  progress: number;
  error?: string;
};

type Prepared = {
  path: string;
  mime: string;
  size: number;
  width: number;
  height: number;
  durationMs?: number;
  thumbnail?: { path: string; size: number };
};

type Job = {
  asset: ImagePicker.ImagePickerAsset & { kind: MediaType };
  prepared?: Prepared;
  /** Row created by requestUpload and not confirmed yet. */
  mediaId?: string;
  abort?: AbortController;
};

// 720p H.264 around 2 Mbit/s (T-942): a 60 s video weighs about 15 Mo.
const VIDEO_OPTIONS = {
  compressionMethod: 'manual',
  maxSize: 1280,
  bitrate: 2_000_000,
  preserveMetadata: false, // drops the GPS position
} as const;
// Re-encoding the JPEG drops the EXIF block (GPS position included).
const PHOTO_OPTIONS = {
  compressionMethod: 'manual',
  maxWidth: 2048,
  maxHeight: 2048,
  quality: 0.8,
  output: 'jpg',
} as const;

const fileSize = async (path: string) => Number(await getFileSize(path));

async function prepare(asset: Job['asset']): Promise<Prepared> {
  let prepared: Prepared;
  if (asset.kind === 'video') {
    const path = await VideoCompressor.compress(asset.uri, VIDEO_OPTIONS);
    const [meta, thumbnail] = await Promise.all([
      getVideoMetaData(path),
      createVideoThumbnail(path),
    ]);
    prepared = {
      path,
      mime: 'video/mp4',
      size: await fileSize(path),
      width: meta.width,
      height: meta.height,
      durationMs: Math.round(asset.duration ?? meta.duration * 1000),
      thumbnail: { path: thumbnail.path, size: await fileSize(thumbnail.path) },
    };
  } else {
    const path = await ImageCompressor.compress(asset.uri, PHOTO_OPTIONS);
    const meta = await getImageMetaData(path);
    prepared = {
      path,
      mime: 'image/jpeg',
      size: await fileSize(path),
      width: meta.ImageWidth,
      height: meta.ImageHeight,
    };
  }
  if (prepared.size > MAX_BYTES[asset.kind])
    throw new Error(
      `Même compressé, ce fichier dépasse ${MAX_BYTES[asset.kind] / 1024 / 1024} Mo.`,
    );
  return prepared;
}

/** PUT of a local file to a presigned URL: type and size must be the signed ones. */
async function put(
  url: string,
  path: string,
  mime: string,
  signal: AbortSignal,
  onProgress?: (sent: number, total: number) => void,
) {
  const response = (await backgroundUpload(
    url,
    path,
    {
      uploadType: UploadType.BINARY_CONTENT,
      httpMethod: 'PUT',
      mimeType: mime,
      headers: { 'Content-Type': mime },
    },
    onProgress,
    signal,
  )) as { status?: number } | undefined;
  const status = response?.status ?? 0;
  if (status < 200 || status >= 300) throw new Error('upload failed');
}

function errorMessage(err: unknown) {
  // The API's messages are in French (quota, size, duration).
  if (err instanceof TRPCClientError && err.data?.code === 'BAD_REQUEST') return err.message;
  if (err instanceof Error && err.message.startsWith('Même compressé')) return err.message;
  return 'L’envoi a échoué. Vérifie ta connexion et réessaie.';
}

/**
 * Picks photos and videos, then for each one, in turn: compression, presigned upload, confirm.
 * `ready` counts the trip's uploaded media; `onUploaded` refreshes them once one is confirmed.
 */
export function useMediaUpload(
  tripId: string,
  ready: { total: number; videos: number },
  onUploaded: (mediaId: string) => Promise<unknown>,
) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [refusals, setRefusals] = useState<string[]>([]);
  const jobs = useRef(new Map<string, Job>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const nextId = useRef(0);

  const patch = (id: string, change: Partial<UploadItem>) =>
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...change } : item)));
  const drop = (id: string) => {
    jobs.current.delete(id);
    setItems((list) => list.filter((item) => item.id !== id));
  };

  /** Drops a row that never got its file (failed or cancelled upload): it takes quota. */
  const forgetPending = async (job: Job) => {
    const mediaId = job.mediaId;
    job.mediaId = undefined;
    if (mediaId) await trpcClient.creatorTrip.media.remove.mutate({ mediaId }).catch(() => {});
  };

  const run = async (id: string) => {
    const job = jobs.current.get(id);
    if (!job) return; // cancelled while waiting
    const abort = new AbortController();
    job.abort = abort;
    // A cancel can land between two steps: the native upload only hears an abort while it runs.
    const cancelled = async () => {
      if (abort.signal.aborted) await forgetPending(job);
      return abort.signal.aborted;
    };
    try {
      patch(id, { status: 'preparing', progress: 0, error: undefined });
      await forgetPending(job);
      job.prepared ??= await prepare(job.asset);
      if (await cancelled()) return;
      const file = job.prepared;

      const upload = await trpcClient.creatorTrip.media.requestUpload.mutate({
        tripId,
        type: job.asset.kind,
        mime: file.mime,
        size: file.size,
        width: file.width,
        height: file.height,
        durationMs: file.durationMs,
        thumbnailSize: file.thumbnail?.size,
      });
      job.mediaId = upload.mediaId;
      if (await cancelled()) return;
      patch(id, { status: 'uploading' });

      if (upload.thumbnailUploadUrl && file.thumbnail)
        await put(upload.thumbnailUploadUrl, file.thumbnail.path, 'image/jpeg', abort.signal);
      let shown = 0;
      await put(upload.uploadUrl, file.path, file.mime, abort.signal, (sent, total) => {
        const progress = total > 0 ? Math.floor((sent / total) * 20) / 20 : 0; // 5 % steps
        if (progress !== shown) patch(id, { progress: (shown = progress) });
      });
      if (await cancelled()) return;
      await trpcClient.creatorTrip.media.confirm.mutate({ mediaId: upload.mediaId });
      job.mediaId = undefined;
      await onUploaded(upload.mediaId);
      drop(id);
    } catch (err) {
      if (!(await cancelled())) patch(id, { status: 'error', error: errorMessage(err) });
    } finally {
      job.abort = undefined;
    }
  };

  const enqueue = (id: string) => {
    queue.current = queue.current.then(() => run(id));
  };

  const pick = async ({ onePhoto = false } = {}) => {
    const inFlight = {
      total: ready.total + items.length,
      videos: ready.videos + items.filter((item) => item.type === 'video').length,
    };
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: onePhoto ? ['images'] : ['images', 'videos'],
      allowsMultipleSelection: !onePhoto,
      orderedSelection: true,
      selectionLimit: onePhoto ? 1 : Math.max(MAX_MEDIA_PER_TRIP - inFlight.total, 1),
      quality: 1,
    });
    if (result.canceled) return;
    const picked = result.assets.map((asset) => {
      const kind: MediaType = asset.type === 'video' ? 'video' : 'photo';
      return { type: kind, durationMs: asset.duration, asset: { ...asset, kind } };
    });
    const selection = selectAssets(picked, inFlight);
    setRefusals(selection.refusals);
    const added = selection.accepted.map(({ asset }) => {
      const id = `upload-${nextId.current++}`;
      jobs.current.set(id, { asset });
      return {
        id,
        type: asset.kind,
        previewUri: asset.kind === 'photo' ? asset.uri : null,
        status: 'preparing' as const,
        progress: 0,
      };
    });
    setItems((list) => [...list, ...added]);
    added.forEach((item) => enqueue(item.id));
  };

  const retry = (id: string) => {
    patch(id, { status: 'preparing', progress: 0, error: undefined });
    enqueue(id);
  };

  const cancel = (id: string) => {
    const job = jobs.current.get(id);
    drop(id);
    // A running job removes its own row once it sees the abort; an idle one (error) has none left.
    job?.abort?.abort();
    if (job && !job.abort) void forgetPending(job);
  };

  return { items, refusals, pick, retry, cancel };
}

export type MediaUpload = ReturnType<typeof useMediaUpload>;
