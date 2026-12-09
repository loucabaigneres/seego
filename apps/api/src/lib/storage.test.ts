import { describe, expect, it, vi } from 'vitest';

vi.mock('../env.js', () => ({
  env: {
    S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
    S3_BUCKET: 'seego-media-test',
    S3_ACCESS_KEY_ID: 'key',
    S3_SECRET_ACCESS_KEY: 'secret',
    MEDIA_PUBLIC_URL: 'https://media.test/',
  },
}));

const { buildMediaKey, presignPut, validateMedia } = await import('./storage.js');

const MB = 1024 * 1024;

describe('validateMedia', () => {
  it('accepts a known type up to its limit', () => {
    expect(validateMedia('image/jpeg', 15 * MB).ext).toBe('jpg');
    expect(validateMedia('video/quicktime', 100 * MB).ext).toBe('mov');
  });

  it.each([
    ['application/pdf', 10],
    ['image/jpeg', 0],
    ['image/jpeg', -1],
    ['image/jpeg', 1.5],
    ['image/jpeg', 15 * MB + 1],
    ['video/mp4', 100 * MB + 1],
  ])('rejects %s of %d bytes', (type, size) => {
    expect(() => validateMedia(type, size)).toThrow();
  });
});

describe('buildMediaKey', () => {
  it('prefixes by user and gives each upload a unique name', () => {
    const a = buildMediaKey('user-1', 'jpg');
    expect(a).toMatch(/^creators\/user-1\/[0-9a-f-]{36}\.jpg$/);
    expect(buildMediaKey('user-1', 'jpg')).not.toBe(a);
  });
});

describe('presignPut', () => {
  it('signs type and size and never leaks the secret', async () => {
    const { key, uploadUrl, publicUrl } = await presignPut('user-1', 'image/png', 1234);
    const url = new URL(uploadUrl);
    expect(url.pathname).toBe(`/seego-media-test/${key}`);
    expect(url.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toEqual(
      expect.arrayContaining(['content-length', 'content-type']),
    );
    expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(uploadUrl).not.toContain('secret');
    expect(publicUrl).toBe(`https://media.test/${key}`);
  });

  it('refuses to sign an invalid file', async () => {
    await expect(presignPut('user-1', 'image/gif', 10)).rejects.toThrow();
  });
});
