# Seego - API

Fastify server for every Seego client (web, mobile, admin, landing page): Better Auth for sessions, tRPC for the API, plus a few plain HTTP routes.

## Run

The usual way is Docker, from the root (Postgres/PostGIS + API with `tsx watch`, repo mounted):

```bash
docker compose up -d --build  # http://localhost:3000
```

Without Docker (Postgres must be reachable, use `localhost` in `DATABASE_URL`):

```bash
pnpm turbo run dev --filter "@seego/api"
```

`turbo` builds `@seego/database` first (`^build`): the API imports it from `dist/`.

| Script      | What it does                            |
| ----------- | --------------------------------------- |
| `dev`       | `tsx watch src/index.ts`                |
| `build`     | `tsc` to `dist/`                        |
| `start`     | `node dist/index.js` (production image) |
| `typecheck` | `tsc --noEmit`                          |
| `lint`      | ESLint (shared base config)             |
| `format`    | Prettier check                          |
| `test`      | Vitest                                  |

Run one test file: `pnpm --filter "@seego/api" exec vitest run src/lib/itinerary/scoring.test.ts` (or `-t "<name>"`).

## Environment

Validated with Zod in `src/env.ts`: the process exits if a variable is missing or invalid. The full list with example values is in the [root README](../../README.md#3-environment-variables).

| Variable                                        | Notes                                                                                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`, `PORT`, `NODE_ENV`              | `NODE_ENV` defaults to `development`                                                                                                              |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`         | Secret ≥ 10 chars. In prod, `BETTER_AUTH_URL` is the front URL (proxy)                                                                            |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`      | Required                                                                                                                                          |
| `APPLE_CLIENT_ID`                               | Required, Services ID of the Apple redirect flow (web, later Android)                                                                             |
| `APPLE_APP_BUNDLE_IDENTIFIER`                   | Required, audience of the native Sign in with Apple token                                                                                         |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`                 | Required, Sign in with Apple key that signs the client secret                                                                                     |
| `APPLE_PRIVATE_KEY`                             | Required, content of the `.p8` key (line breaks may be written `\n`)                                                                              |
| `FRONTEND_URL`                                  | Defaults to `http://localhost:5173`; trusted origin + email links                                                                                 |
| `AI_MODEL`, `GEMINI_API_KEY`, `MISTRAL_API_KEY` | `provider:model` (`google:` or `mistral:`) and that provider's key: post analysis and "Pourquoi {ville}" texts (without it, a text built by code) |
| `RESEND_API_KEY`                                | Required, must start with `re_`                                                                                                                   |

## HTTP surface (`src/index.ts`)

| Route                 | What                                                                            |
| --------------------- | ------------------------------------------------------------------------------- |
| `/api/auth/*`         | Better Auth (Fastify request bridged to a Fetch `Request`)                      |
| `/trpc`               | tRPC `appRouter`                                                                |
| `/health`             | Health check (pinged by UptimeRobot)                                            |
| `/image-proxy?url=`   | Proxies known place images (`src/routes/image-proxy.ts`)                        |
| `/unsubscribe?token=` | Newsletter unsubscribe, GET page + one-click POST (`src/routes/unsubscribe.ts`) |

CORS is an allowlist hard-coded in `src/index.ts` (seego.fr domains, `*.vercel.app`, `localhost`). A new front domain must also be added to `trustedOrigins` in `src/lib/auth.ts`.

## Auth (`src/lib/auth.ts`)

- Email + password with mandatory email verification by 6-digit OTP (`emailOTP` plugin), password reset by email.
- Google (browser redirect flow) and Apple (see below).
- `expo()` plugin for the mobile app (`seego://` scheme, `exp://` and `localhost:8081` in development).
- `admin()` plugin: default role `traveler`, only `admin` opens the back-office.

### Sign in with Apple

Configured as in the [Better Auth docs](https://www.better-auth.com/docs/authentication/apple), with two flows side by side:

- **Redirect** (web, later Android): the browser goes to Apple, which posts the result (`form_post`) to `<BETTER_AUTH_URL>/api/auth/callback/apple`. The code is exchanged with the Services ID (`APPLE_CLIENT_ID`) and a client secret.
- **Native iOS**: the app sends Apple's identity token, whose audience is the bundle ID. `audience` lists both the bundle ID and the Services ID, so both kinds of token are accepted.

The client secret is an ES256 JWT signed at runtime with the `.p8` key (`src/lib/apple/clientSecret.ts`, valid 6 months, renewed a day before expiry): nothing to generate by hand. `https://appleid.apple.com` is a trusted origin (it posts the callback), and the Fastify bridge forwards form bodies as is.

Apple Developer setup (Certificates, Identifiers & Profiles):

1. **App ID** `fr.seego.app` with _Sign in with Apple_ (primary).
2. **Services ID** (the `APPLE_CLIENT_ID`), _Sign in with Apple_ enabled and grouped with `fr.seego.app`, with one domain and return URL per environment. `BETTER_AUTH_URL` is the API URL, so:
   - production: domain `api.seego.fr`, return URL `https://api.seego.fr/api/auth/callback/apple`;
   - staging: domain `api-staging.seego.fr`, return URL `https://api-staging.seego.fr/api/auth/callback/apple`.
3. **Key** with _Sign in with Apple_, configured on `fr.seego.app`: its Key ID and the `.p8` content go in `APPLE_KEY_ID` / `APPLE_PRIVATE_KEY`, the Team ID in `APPLE_TEAM_ID`.

Apple only accepts HTTPS return URLs on registered domains, so the redirect flow cannot run on `localhost`: test it on staging (`app-staging.seego.fr`).

The native iOS flow works locally as usual.

### Account deletion (`user.deleteAccount`)

GDPR erasure and App Store guideline 5.1.1(v). The client sends the typed word `SUPPRIMER`; the session must be under 24 h old (`PRECONDITION_FAILED` otherwise, the user signs in again).

- `lib/account/deleteAccount.ts` erases everything in one transaction. Several tables hold a `user_id` without a foreign key (`trip`, `swipe`, `imported_inspiration`, `payment_transaction`, `places.owner_user_id`), so they are cleaned explicitly; sessions, linked accounts, trip memberships and onboarding answers follow the `user` row by cascade.
- Deletions are serialised (`pg_advisory_xact_lock`), so a group trip is never handed to a member being deleted at the same time; a missing heir rolls the whole deletion back.
- Owned group trips with other members go to the member who joined first; other owned trips are deleted with their days, activities, documents and payments. Private imported places are deleted, or, when another user's trip or swipe uses them, kept with nothing left pointing to the user (`owner_user_id = null`, `source_url = deleted-import:<id>`, owner and URL removed from `place_details.details.legacy`).
- Imports archived in `legacy_discovery_content` are erased too: the archive is read-only, except for deletions in a transaction that sets `seego.legacy_erasure` (migration 0010).
- Pending verification codes are deleted by exact identifier (`<type>-otp-<email>`), password reset links by user (`reset-password:*` whose `value` is the user ID).
- Apple accounts (`lib/apple/revoke.ts`, Sign in with Apple key): from the iOS app, a fresh authorization code is exchanged (bundle ID) and the token revoked, only if its Apple ID is the account's; from the web, or for another Apple ID, the refresh token Better Auth stored at a redirect-flow sign-in is revoked (Services ID). Each call to Apple times out after 10 s. Best effort: an account with nothing to revoke, or Apple being unreachable, does not block the deletion.

## tRPC

- `src/trpc/init.ts`: `publicProcedure`, `protectedProcedure` (needs a session), `adminProcedure` (session + `role === 'admin'`, otherwise `FORBIDDEN`).
- `src/trpc/router.ts`: `appRouter`, a few procedures inline, the rest in `src/trpc/routers/*` (`group`, `user`, `inspiration`, `onboarding`, `waitlist`, `admin`, `discovery`, `itinerary`). Zod input schemas live in `src/trpc/schemas/*`.
- No superjson transformer: dates cross the wire as strings.
- Guests use the app before signing up: many procedures are public and take a `guestId`. Identity is `ctx.user?.id ?? input.guestId`; guest trips are claimed after sign-up.
- Clients only import the **type** `AppRouter` from `src/trpc/router` and derive `RouterInputs` / `RouterOutputs` from it.

## Domain logic (`src/lib`)

| Folder / file                                    | Role                                                                  |
| ------------------------------------------------ | --------------------------------------------------------------------- |
| `itinerary/`                                     | Trip planner: scoring, selection, geo helpers, replacements           |
| `recommendation/`                                | Discovery card recommendation algorithm                               |
| `socialImport/`                                  | Instagram / TikTok scraping (Open Graph, subtitles, hashtags, images) |
| `inspiration/`, `aiAnalysis.ts`, `aiProvider.ts` | AI analysis of imported posts (AI SDK, Google or Mistral)             |
| `geocoding.ts`, `importedPlaces.ts`              | Place resolution for imported content                                 |
| `adminRoles.ts`                                  | Rules to grant / revoke the `admin` role (see `apps/admin/README.md`) |
| `email.ts`, `unsubscribe.ts`                     | Transactional emails (Resend) and unsubscribe tokens                  |

## Deployment

The root `Dockerfile` prunes the monorepo for `@seego/api` (`turbo prune`), builds it, then `pnpm deploy --prod` copies the API alone (its `dist`, `@seego/database`'s `dist`, production dependencies) into a bare `node:24-alpine` (no npm, pnpm or sources), run as the `node` user with `node --import ./dist/instrument.js dist/index.js`. `docker.pnpmfile.cjs` keeps out of that copy packages the dependency graph pulls in but the API never loads (better-auth's optional peers such as the Expo stack, `typescript`, Sentry's bundler plugins). After touching it, or adding a dependency loaded only at runtime, build the image and start it once (`docker build -t seego-api . && docker run --env-file apps/api/.env -p 3000:3000 seego-api`, `DATABASE_URL` reachable from the container). The CD pushes the image to Docker Hub (`latest` for `main`, `staging` for `develop`), applies the Drizzle migrations to Supabase, then triggers the Render deploy hook.
