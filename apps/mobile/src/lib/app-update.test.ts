import { checkUpdateRequired, getAppVersionHeaders, isUpdateRequired } from './app-update';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.2.0' } },
}));

describe('getAppVersionHeaders', () => {
  it('sends the platform and the version in the format the API parses', () => {
    expect(getAppVersionHeaders()).toEqual({ 'x-seego-mobile-app': 'ios/1.2.0' });
  });
});

describe('checkUpdateRequired', () => {
  it('only reacts to the flag of the API, then stays on', () => {
    checkUpdateRequired(undefined);
    checkUpdateRequired(null);
    checkUpdateRequired({ upgradeRequired: false });
    expect(isUpdateRequired()).toBe(false);

    checkUpdateRequired({ upgradeRequired: true });
    checkUpdateRequired({ upgradeRequired: false });
    expect(isUpdateRequired()).toBe(true);
  });
});
