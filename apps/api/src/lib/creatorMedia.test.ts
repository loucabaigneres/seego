import { describe, expect, it } from 'vitest';
import { mediaRefusal } from './creatorMedia.js';

const none = { total: 0, videos: 0 };
const video = { type: 'video', mime: 'video/mp4', durationMs: 60_000, thumbnailSize: 10 } as const;

describe('mediaRefusal', () => {
  it('accepts a photo and a 60 s video', () => {
    expect(mediaRefusal({ type: 'photo', mime: 'image/jpeg' }, none)).toBeNull();
    expect(mediaRefusal(video, none)).toBeNull();
  });

  it('rejects a type that does not match the MIME', () => {
    expect(mediaRefusal({ type: 'photo', mime: 'video/mp4' }, none)).toMatch(/format/);
  });

  it('rejects a video over 60 s, or without duration or thumbnail', () => {
    expect(mediaRefusal({ ...video, durationMs: 60_001 }, none)).toMatch(/60 secondes/);
    expect(mediaRefusal({ ...video, durationMs: undefined }, none)).toMatch(/durée/);
    expect(mediaRefusal({ ...video, thumbnailSize: undefined }, none)).toMatch(/miniature/);
  });

  it('keeps 20 media per trip, 5 of them videos', () => {
    expect(mediaRefusal({ type: 'photo', mime: 'image/jpeg' }, { total: 20, videos: 0 })).toMatch(
      /20 médias/,
    );
    expect(mediaRefusal(video, { total: 5, videos: 5 })).toMatch(/5 vidéos/);
    expect(mediaRefusal({ type: 'photo', mime: 'image/jpeg' }, { total: 5, videos: 5 })).toBeNull();
  });
});
