import * as Sentry from '@sentry/node';

import { env } from './env.js';

Sentry.init({
  dsn: env.SENTRY_DSN,
  environment: env.SENTRY_ENVIRONMENT,
  // Commit SHA baked into the Docker image by the CD (same value as /health's gitSha).
  release: process.env.GIT_SHA,
  // No personal data: SDK v11 collects everything by default, and tRPC inputs (medical
  // conditions included) travel in request bodies and in the ?input= query string.
  dataCollection: {
    userInfo: false, // we set the user id ourselves, nothing else
    cookies: false,
    httpHeaders: { request: { allow: ['user-agent'] }, response: false },
    httpBodies: [],
    urlQueryParams: false,
    stackFrameVariables: false,
    databaseQueryData: false,
    genAI: { inputs: false, outputs: false },
  },
});
