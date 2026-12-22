// Upload rules of a creator trip's media (T-942). The phone checks the same ones first.
export const MAX_MEDIA_PER_TRIP = 20;
export const MAX_VIDEOS_PER_TRIP = 5;
export const MAX_VIDEO_DURATION_MS = 60_000;

export type MediaType = 'photo' | 'video';

export type MediaRequest = {
  type: MediaType;
  mime: string;
  durationMs?: number;
  thumbnailSize?: number;
};

/**
 * Why this upload is refused, or null. `existing` counts the trip's pending and ready media, so
 * an unconfirmed upload still takes its place (orphans are cleaned up by T-960).
 */
export function mediaRefusal(
  request: MediaRequest,
  existing: { total: number; videos: number },
): string | null {
  const family = request.type === 'photo' ? 'image/' : 'video/';
  if (!request.mime.startsWith(family)) return 'Le format ne correspond pas au type de média.';
  if (existing.total >= MAX_MEDIA_PER_TRIP)
    return `Tu as atteint la limite de ${MAX_MEDIA_PER_TRIP} médias pour ce voyage.`;
  if (request.type === 'video') {
    if (existing.videos >= MAX_VIDEOS_PER_TRIP)
      return `Tu as atteint la limite de ${MAX_VIDEOS_PER_TRIP} vidéos pour ce voyage.`;
    if (request.durationMs === undefined) return 'La durée de la vidéo est manquante.';
    if (request.durationMs > MAX_VIDEO_DURATION_MS)
      return `Une vidéo doit durer au plus ${MAX_VIDEO_DURATION_MS / 1000} secondes.`;
    if (request.thumbnailSize === undefined) return 'La miniature de la vidéo est manquante.';
  }
  return null;
}
