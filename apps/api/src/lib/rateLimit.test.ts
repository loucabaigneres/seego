import { describe, expect, it } from 'vitest';
import { FixedWindowLimiter } from './rateLimit.js';

describe('FixedWindowLimiter', () => {
  it('allows up to max hits per window, per key', () => {
    let now = 0;
    const limiter = new FixedWindowLimiter(2, 60_000, () => now);
    expect(limiter.hit('a')).toBe(true);
    expect(limiter.hit('a')).toBe(true);
    expect(limiter.hit('a')).toBe(false);
    expect(limiter.hit('b')).toBe(true);

    now = 60_000;
    expect(limiter.hit('a')).toBe(true);
  });
});
