import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchInstagramMedia } from './instagram.js';

const captionOf = async (content: string) => {
  const html = `<meta property="og:description" content="${content}" />`;
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(html))),
  );
  return (await fetchInstagramMedia('https://www.instagram.com/p/abc/')).caption;
};

afterEach(() => vi.unstubAllGlobals());

describe('fetchInstagramMedia caption', () => {
  it.each([
    ['728 likes, 53 comments - some.author on December 29, 2024: &quot;Mes adresses&quot;. '],
    ['12K likes, 1,204 comments - some.author on December 29, 2024: &quot;Mes adresses&quot;.'],
    ['some_author le December 27, 2026: &quot;Mes adresses&quot;.'],
  ])('keeps only the caption of %s', async (content) => {
    expect(await captionOf(content)).toBe('Mes adresses');
  });

  it('keeps an unknown format as it is', async () => {
    expect(await captionOf('Paris on a budget: 3 adresses')).toBe('Paris on a budget: 3 adresses');
  });

  it('reads the attributes in any order', async () => {
    const html = `<meta content="J'ai testé" property="og:description" /><meta property="og:image" content="https://cdn.example.com/a.jpg?x=1&amp;y=2" />`;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(html))),
    );
    expect(await fetchInstagramMedia('https://www.instagram.com/p/abc/')).toEqual({
      caption: "J'ai testé",
      imageUrls: ['https://cdn.example.com/a.jpg?x=1&y=2'],
      transcript: null,
    });
  });

  it('does not cut the caption at an apostrophe', async () => {
    expect(await captionOf("J'ai testé 3 restos")).toBe("J'ai testé 3 restos");
  });
});
