const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');

// Expo's default config plus Sentry's: debug IDs in the bundle and its source maps.
const config = getSentryExpoConfig(__dirname);

// inlineRem: 16 keeps Tailwind sizes identical to the web app (NativeWind defaults to 14).
module.exports = withNativeWind(config, { input: './src/global.css', inlineRem: 16 });
