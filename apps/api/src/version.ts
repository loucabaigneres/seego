import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/** Version of the API, bumped by Changesets in apps/api/package.json. */
export const APP_VERSION = pkg.version;
