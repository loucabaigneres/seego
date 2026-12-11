import type { Config } from 'tailwindcss';
import nativewindPreset from 'nativewind/preset';

import { tailwindTheme } from '@seego/ui/tailwind';

const theme = tailwindTheme();

export default {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [nativewindPreset],
  // The app is light-only (app.json `userInterfaceStyle`); `media` would crash when Expo forces the scheme.
  darkMode: 'class',
  theme: {
    extend: {
      ...theme,
      // The charte's serif sizes, ~15% smaller on phones: they read too large next to the sans text.
      fontSize: {
        ...theme.fontSize,
        display: ['60px', { lineHeight: '60px' }],
        title: ['32px', { lineHeight: '34px' }],
        section: ['22px', { lineHeight: '26px' }],
      },
    },
  },
  plugins: [],
} satisfies Config;
