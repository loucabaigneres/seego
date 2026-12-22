import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  compareVersions,
  isOutdated,
  MIN_MOBILE_VERSION,
  parseMobileApp,
  RECOMMENDED_MOBILE_VERSION,
  recommendedUpdate,
} from './mobileVersion.js';

describe('parseMobileApp', () => {
  it('reads the platform and the version', () => {
    expect(parseMobileApp('ios/1.2.0')).toEqual({ platform: 'ios', version: '1.2.0' });
  });

  it.each([undefined, '', 'web/1.2.0', 'ios/1.2', 'ios/latest', ['ios/1.2.0']])(
    'ignores %j',
    (value) => {
      expect(parseMobileApp(value)).toBeNull();
    },
  );
});

describe('isOutdated', () => {
  const minimum = { ios: '1.10.0', android: '1.2.0' };

  it('compares numbers, not text', () => {
    expect(compareVersions('1.9.0', '1.10.0')).toBeLessThan(0);
    expect(isOutdated({ platform: 'ios', version: '1.9.0' }, minimum)).toBe(true);
  });

  it('accepts the minimum version and newer ones', () => {
    expect(isOutdated({ platform: 'ios', version: '1.10.0' }, minimum)).toBe(false);
    expect(isOutdated({ platform: 'ios', version: '2.0.0' }, minimum)).toBe(false);
  });

  it('has one minimum per platform', () => {
    expect(isOutdated({ platform: 'android', version: '1.9.0' }, minimum)).toBe(false);
  });
});

describe('recommendedUpdate', () => {
  const recommended = { ios: '1.3.0', android: '1.2.0' };

  it('suggests the version of the platform to older apps only', () => {
    expect(recommendedUpdate({ platform: 'ios', version: '1.2.0' }, recommended)).toBe('1.3.0');
    expect(recommendedUpdate({ platform: 'android', version: '1.2.0' }, recommended)).toBeNull();
  });

  it('suggests nothing to the other clients', () => {
    expect(recommendedUpdate(null, recommended)).toBeNull();
  });
});

describe('configured versions', () => {
  it('never exceed the current mobile version: users would have nothing to update to', () => {
    const { version } = JSON.parse(
      readFileSync(new URL('../../../mobile/package.json', import.meta.url), 'utf8'),
    ) as { version: string };
    for (const configured of [MIN_MOBILE_VERSION, RECOMMENDED_MOBILE_VERSION]) {
      expect(compareVersions(configured.ios, version)).toBeLessThanOrEqual(0);
      expect(compareVersions(configured.android, version)).toBeLessThanOrEqual(0);
    }
  });
});
