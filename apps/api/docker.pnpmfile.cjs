// pnpm hook used only by `pnpm deploy` in the root Dockerfile, never by the normal install.
//
// It trims, from the API's production image, packages that the dependency graph pulls in but
// that the API never loads at runtime. The versions stay those of the lockfile: this only
// leaves edges out. The Docker image is smoke-tested after each change (see apps/api/README.md).
//
// - Optional peers of better-auth and @better-auth/expo (vitest, drizzle-kit, next, expo-*,
//   react-native...): pnpm resolves an optional peer whenever the workspace has it, so the
//   lockfile ties them to the API's devDependencies and to the mobile app's Expo stack. The
//   server code imports none of them.
// - typescript, a peer of @trpc/server for its types only.
// - @sentry/bundler-plugins (and the Sentry CLI under it), only used by the @sentry/node/vite,
//   /rollup, /webpack and /esbuild build plugins, never by the SDK the API runs.
const STRIP_OPTIONAL_PEERS = new Set(['better-auth', '@better-auth/expo']);
const STRIP_PEERS = { '@trpc/server': ['typescript'] };
const STRIP_DEPENDENCIES = { '@sentry/node': ['@sentry/bundler-plugins'] };

function readPackage(pkg) {
  if (STRIP_OPTIONAL_PEERS.has(pkg.name) && pkg.peerDependenciesMeta) {
    for (const [name, meta] of Object.entries(pkg.peerDependenciesMeta)) {
      if (meta && meta.optional) {
        delete pkg.peerDependencies?.[name];
        delete pkg.peerDependenciesMeta[name];
      }
    }
  }
  for (const name of STRIP_PEERS[pkg.name] ?? []) {
    delete pkg.peerDependencies?.[name];
    delete pkg.peerDependenciesMeta?.[name];
  }
  for (const name of STRIP_DEPENDENCIES[pkg.name] ?? []) {
    delete pkg.dependencies?.[name];
  }
  return pkg;
}

module.exports = { hooks: { readPackage } };
