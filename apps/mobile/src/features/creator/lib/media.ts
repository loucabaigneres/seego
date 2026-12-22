// Same limits as the API (apps/api/src/lib/creatorMedia.ts and storage.ts), from the T-942 study.
export const MAX_MEDIA_PER_TRIP = 20;
export const MAX_VIDEOS_PER_TRIP = 5;
export const MAX_VIDEO_DURATION_MS = 60_000;
const MB = 1024 * 1024;
export const MAX_BYTES = { photo: 5 * MB, video: 25 * MB } as const;

export type MediaType = 'photo' | 'video';

/** What the gallery gives back, reduced to what the rules need. */
export type PickedAsset = { type: MediaType; durationMs?: number | null };

/**
 * Keeps the picked assets that fit, in order, and says why the others were left out.
 * `existing` counts the trip's media, uploaded or on their way.
 */
export function selectAssets<T extends PickedAsset>(
  assets: T[],
  existing: { total: number; videos: number },
) {
  const accepted: T[] = [];
  const refusals = new Set<string>();
  let { total, videos } = existing;
  for (const asset of assets) {
    if (total >= MAX_MEDIA_PER_TRIP) {
      refusals.add(`Pas plus de ${MAX_MEDIA_PER_TRIP} médias par voyage.`);
      continue;
    }
    if (asset.type === 'video') {
      if ((asset.durationMs ?? 0) > MAX_VIDEO_DURATION_MS) {
        refusals.add(
          `Les vidéos de plus de ${MAX_VIDEO_DURATION_MS / 1000} secondes sont refusées.`,
        );
        continue;
      }
      if (videos >= MAX_VIDEOS_PER_TRIP) {
        refusals.add(`Pas plus de ${MAX_VIDEOS_PER_TRIP} vidéos par voyage.`);
        continue;
      }
      videos++;
    }
    total++;
    accepted.push(asset);
  }
  return { accepted, refusals: [...refusals] };
}

/** Moves one id a place before (-1) or after (+1); unchanged at either end. */
export function moveId(ids: string[], id: string, step: -1 | 1) {
  const from = ids.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** Puts the id first: the first media is the cover. */
export function makeCover(ids: string[], id: string) {
  return ids.includes(id) ? [id, ...ids.filter((other) => other !== id)] : ids;
}

/** 42 000 ms → « 0:42 ». */
export function formatDuration(ms: number) {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
