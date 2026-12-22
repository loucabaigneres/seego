import { sentryVitePlugin } from '@sentry/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

// https://vite.dev/config/
export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    tanstackRouter({
      target: 'react',
      routesDirectory: './src/app/routes',
      generatedRouteTree: './src/app/routeTree.gen.ts',
    }),
    react(),
    tailwindcss(),
    // Must stay last. Uploads the source maps to Sentry, then removes them from dist/ so they are
    // never deployed. Only runs with SENTRY_AUTH_TOKEN (CD): without it, no source map is built.
    sentryVitePlugin({
      org: 'seegofrance',
      project: 'admin',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: { name: `seego-admin@${pkg.version}`, setCommits: false },
      telemetry: false,
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5175,
    strictPort: true, // Exit if the port is already in use
  },
  preview: {
    port: 5175,
    strictPort: true, // Exit if the port is already in use
  },
});
