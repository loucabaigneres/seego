import { formatDuration, makeCover, moveId, selectAssets, type PickedAsset } from './media';

const photo: PickedAsset = { type: 'photo' };
const video = (durationMs: number): PickedAsset => ({ type: 'video', durationMs });

describe('selectAssets', () => {
  it('keeps everything within the limits', () => {
    const result = selectAssets([photo, video(60_000)], { total: 0, videos: 0 });
    expect(result.accepted).toHaveLength(2);
    expect(result.refusals).toEqual([]);
  });

  it('refuses a video over 60 s with a clear message', () => {
    const result = selectAssets([video(60_001), photo], { total: 0, videos: 0 });
    expect(result.accepted).toEqual([photo]);
    expect(result.refusals).toEqual(['Les vidéos de plus de 60 secondes sont refusées.']);
  });

  it('stops at 20 media and 5 videos', () => {
    expect(selectAssets([photo, photo], { total: 19, videos: 0 }).accepted).toHaveLength(1);
    const result = selectAssets([video(1000), photo], { total: 5, videos: 5 });
    expect(result.accepted).toEqual([photo]);
    expect(result.refusals).toEqual(['Pas plus de 5 vidéos par voyage.']);
  });
});

describe('ordering', () => {
  const ids = ['a', 'b', 'c'];

  it('moves an id one place', () => {
    expect(moveId(ids, 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveId(ids, 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(moveId(ids, 'a', -1)).toBe(ids);
    expect(moveId(ids, 'c', 1)).toBe(ids);
  });

  it('puts the cover first', () => {
    expect(makeCover(ids, 'c')).toEqual(['c', 'a', 'b']);
    expect(makeCover(ids, 'z')).toBe(ids);
  });
});

it('formats a duration', () => {
  expect(formatDuration(42_000)).toBe('0:42');
  expect(formatDuration(60_000)).toBe('1:00');
});
