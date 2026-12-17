import { describe, expect, it } from 'vitest';
import { blocksIn, fillBlocks, renderPoll, renderPollResults } from './blocks.js';

const poll = {
  id: 'p1',
  question: 'Lisbonne ou Porto ?',
  options: [
    { key: 'a', label: 'Lisbonne' },
    { key: 'b', label: 'Porto & co' },
  ],
};

describe('fillBlocks', () => {
  const html = '<p>Intro</p><!--seego:top5-->old<!--/seego:top5--><p>Fin</p>';

  it('replaces the content between the markers and keeps them', () => {
    const { html: out, missing } = fillBlocks(html, { top5: 'new' });
    expect(out).toBe('<p>Intro</p><!--seego:top5-->new<!--/seego:top5--><p>Fin</p>');
    expect(missing).toEqual([]);
  });

  it('can be refilled', () => {
    const once = fillBlocks(html, { top5: 'first' }).html;
    expect(fillBlocks(once, { top5: 'second' }).html).toContain('-->second<!--');
  });

  it('reports blocks the template does not mark', () => {
    expect(fillBlocks(html, { chiffre: 'x' }).missing).toEqual(['chiffre']);
  });

  it('does not read $ in the content as a replacement pattern', () => {
    expect(fillBlocks(html, { top5: '$1 $& 10 $' }).html).toContain('-->$1 $& 10 $<!--');
  });
});

describe('blocksIn', () => {
  it('lists the marked blocks', () => {
    expect(blocksIn('<!--seego:sondage--><!--/seego:sondage--><!--seego:top5-->')).toEqual([
      'top5',
      'sondage',
    ]);
  });
});

describe('renderPoll', () => {
  it('links each answer to the vote route with the contact token', () => {
    const html = renderPoll(poll, 'https://api.seego.fr/');
    expect(html).toContain('https://api.seego.fr/vote/p1/a?t={{{contact.vote_token}}}');
    expect(html).toContain('Porto &#38; co');
  });
});

describe('renderPollResults', () => {
  it('shows percentages and the vote count', () => {
    const html = renderPollResults(poll, { a: 3, b: 1 });
    expect(html).toContain('75 %');
    expect(html).toContain('25 %');
    expect(html).toContain('4 votes');
  });

  it('handles a poll without votes', () => {
    expect(renderPollResults(poll, {})).toContain('0 vote');
  });
});
