import AsyncStorage from '@react-native-async-storage/async-storage';

import type * as Analytics from './analytics';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/env', () => ({ POSTHOG_KEY: 'phc_test' }));

interface SentEvent {
  event: string;
  properties: Record<string, unknown>;
}
type MockOptions = { before_send: (sent: SentEvent) => SentEvent };

const mockCapture = jest.fn();
jest.mock('posthog-react-native', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation((_key: string, options: MockOptions) => ({
    capture: (event: string, properties = {}) =>
      mockCapture(options.before_send({ event, properties })),
    optIn: jest.fn().mockResolvedValue(undefined),
    optOut: jest.fn().mockResolvedValue(undefined),
    reset: jest.fn(),
  })),
}));

/** A fresh module, as after an app launch: the consent lives in module state. */
function launch(): { analytics: typeof Analytics; PostHog: jest.Mock } {
  let analytics!: typeof Analytics;
  let PostHog!: jest.Mock;
  jest.isolateModules(() => {
    analytics = jest.requireActual('./analytics');
    PostHog = jest.requireMock<{ default: jest.Mock }>('posthog-react-native').default;
  });
  return { analytics, PostHog };
}

beforeEach(async () => {
  mockCapture.mockClear();
  await AsyncStorage.clear();
});

describe('consent', () => {
  it('never starts PostHog before the user accepts', async () => {
    const { analytics, PostHog } = launch();
    await analytics.initAnalytics();
    analytics.track('logout');
    expect(PostHog).not.toHaveBeenCalled();
    expect(mockCapture).not.toHaveBeenCalled();
  });

  it('measures once accepted, tagged as mobile and without the opening link', async () => {
    const { analytics } = launch();
    await analytics.initAnalytics();
    analytics.answerConsent('granted');
    analytics.track('trip_start_clicked', { mode: 'guided', source: 'hero' });
    expect(mockCapture).toHaveBeenCalledWith({
      event: 'trip_start_clicked',
      properties: { mode: 'guided', source: 'hero', app: 'mobile' },
    });
  });

  it('stops after a refusal', async () => {
    const { analytics } = launch();
    await analytics.initAnalytics();
    analytics.answerConsent('granted');
    analytics.answerConsent('denied');
    analytics.track('logout');
    expect(mockCapture).not.toHaveBeenCalled();
  });
});
