# 🗺️ Seego

Welcome to the main repository for the Seego project, a travel-planning app! This repository uses a **Monorepo** architecture powered by [Turborepo](https://turborepo.dev/) and [pnpm](https://pnpm.io/).

## 🛠️ Tech Stack

- **Package Manager:** pnpm 10.33.2
- **Monorepo Orchestrator:** Turborepo
- **Web (`apps/web`):** React 19 (Vite), TypeScript, TanStack Router, Tailwind CSS v4, Motion (`motion/react`), tRPC client, PostHog
- **Mobile (`apps/mobile`):** React Native (React 19), Expo SDK 57, Expo Router, NativeWind, tRPC client
- **Back-office (`apps/admin`):** React 19 (Vite), TanStack Router + Table v9, shadcn/ui (Base UI), tRPC client
- **Landing page (`apps/landing-page`):** React 19 (Vite), Tailwind CSS v4, Three.js, PostHog
- **Backend (`apps/api`):** Node.js 24 (ESM), Fastify, tRPC, Zod, Better Auth, AI SDK (Google / Mistral), Resend
- **Database (`packages/database`):** PostgreSQL 17 + PostGIS, Drizzle ORM, `postgres.js`
- **Design tokens (`packages/ui`):** framework-free colours, typography, layout and fonts
- **Code Quality:** ESLint v10 (Flat Config), Prettier, Husky, Commitlint, lint-staged, Vitest / Jest
- **Local Infrastructure:** Docker & Docker-Compose

---

## 🏗️ Project Architecture

The codebase is divided into executable applications and shared packages. Each one has its own README.

```bash
seego/
├── apps/
│   ├── admin/            # Back-office (Vite + React + TanStack Router/Table + shadcn/ui), admins only
│   ├── api/              # Backend server (Fastify + tRPC + Better Auth)
│   ├── landing-page/     # Static waitlist teaser (www.seego.fr)
│   ├── mobile/           # Mobile application (React Native + Expo)
│   └── web/              # Web application (Vite + React, app.seego.fr)
├── packages/
│   ├── database/         # Drizzle schema, DB client, migrations and seeds
│   ├── eslint-config/    # Shared ESLint Flat Configs (base, react, architecture)
│   └── ui/               # Design tokens and fonts, single source of truth for the brand
├── docker-compose.yml    # Local infrastructure (PostgreSQL/PostGIS + API, `dev` target of the Dockerfile)
├── turbo.json            # Turborepo tasks configuration
└── pnpm-workspace.yaml   # Monorepo configuration
```

| Package                | README                                                                 |
| ---------------------- | ---------------------------------------------------------------------- |
| `@seego/api`           | [`apps/api/README.md`](apps/api/README.md)                             |
| `@seego/web`           | [`apps/web/README.md`](apps/web/README.md)                             |
| `@seego/mobile`        | [`apps/mobile/README.md`](apps/mobile/README.md)                       |
| `@seego/admin`         | [`apps/admin/README.md`](apps/admin/README.md)                         |
| `@seego/landing-page`  | [`apps/landing-page/README.md`](apps/landing-page/README.md)           |
| `@seego/database`      | [`packages/database/README.md`](packages/database/README.md)           |
| `@seego/ui`            | [`packages/ui/README.md`](packages/ui/README.md)                       |
| `@seego/eslint-config` | [`packages/eslint-config/README.md`](packages/eslint-config/README.md) |

## 🚀 Installation Guide (Onboarding)

### 1. Prerequisites

Ensure you have the following tools installed on your machine:

- [Node.js](https://nodejs.org/) (Version 24 LTS)
- [pnpm](https://pnpm.io/installation) (`npm install -g pnpm@10.33.2`)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine with the Compose plugin: `docker compose`)
- For the mobile app, a native toolchain to build the development build: **Android Studio** (SDK + emulator, JDK 17) and/or **Xcode** (iOS simulator, macOS only). Expo Go is not supported (see [`apps/mobile/README.md`](apps/mobile/README.md)).

### 2. Install Dependencies

At the root of the project, install all packages:
_(Note: This will automatically set up Husky Git Hooks for your local development environment)_

```bash
pnpm install
```

### 3. Environment Variables

The API validates its environment with Zod and refuses to start if a required variable is missing (`apps/api/src/env.ts`). Each front-end has an `.env.example` to copy.

Create `apps/api/.env`:

```env
DATABASE_URL=postgres://admin:password@db:5432/seego
PORT=3000
NODE_ENV=development
BETTER_AUTH_SECRET=generate_a_random_string_here_at_least_10_chars
BETTER_AUTH_URL=http://localhost:3000
GOOGLE_CLIENT_ID=found_in_your_google_cloud_console
GOOGLE_CLIENT_SECRET=found_in_your_google_cloud_console
# Sign in with Apple (all required, see "Sign in with Apple" in apps/api/README.md)
# Services ID (redirect flow: web, Android)
APPLE_CLIENT_ID=your_services_id
# iOS bundle ID (`ios.bundleIdentifier` in apps/mobile/app.json): audience of native tokens
APPLE_APP_BUNDLE_IDENTIFIER=fr.seego.app
# Sign in with Apple key (.p8): Team ID, Key ID and the file content (line breaks as \n)
APPLE_TEAM_ID=BSH2PBLALU
APPLE_KEY_ID=your_key_id
APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
FRONTEND_URL=http://localhost:5173

# AI (optional to start the server): post analysis and the "Pourquoi {ville}" texts of the swipe
# result. Format: "provider:model"
AI_MODEL=mistral:mistral-small-2603
MISTRAL_API_KEY=your_mistral_api_key

# Transactional emails via Resend (required: the server refuses to start without it, must start with "re_")
RESEND_API_KEY=re_your_resend_api_key
# Newsletter (production only, leave unset elsewhere): Resend "Waitlist" segment that waitlist
# leads are synced to, and the signing secret of the webhook pointing at POST /webhooks/resend
# (event contact.updated). Without the segment ID, no contact is ever written to Resend.
# Each contact carries its signed link to our /unsubscribe page in the Resend contact property
# `unsubscribe_url` (must exist on the account): newsletter templates use {{{contact.unsubscribe_url}}}.
# Same for `vote_token` (poll links), `referral_url` and `referral_summary` (referral leaderboard).
# RESEND_WAITLIST_SEGMENT_ID=
# RESEND_WEBHOOK_SECRET=whsec_...
# Newsletter mascot (optional, both needed): adds "Le mot de <name>" to the newsletter editor. The
# image must be online over https: the file is apps/landing-page/public/mascotte.png.
# MASCOT_NAME=
# MASCOT_IMAGE_URL=https://www.seego.fr/mascotte.png
# Signing secret of the Tally survey webhook pointing at POST /webhooks/tally (production only):
# e-mails left at the end of the survey become waitlist leads.
# TALLY_SIGNING_SECRET=

# Creator media (S3 API, optional: without them the API starts but media uploads fail).
# The client uploads straight to the bucket through a presigned URL; keys never leave the API.
# Local: the `minio` service of docker-compose. Use your LAN IP (the phone must reach it, and the
# URL is signed for that host), never localhost or minio:9000.
# S3_ENDPOINT=http://192.168.1.20:9000
# S3_BUCKET=seego-media-dev
# S3_ACCESS_KEY_ID=minioadmin
# S3_SECRET_ACCESS_KEY=minioadmin
# MEDIA_PUBLIC_URL=http://192.168.1.20:9000/seego-media-dev
# Cloudflare R2 (staging/prod, or the shared dev bucket): R2 API token scoped to the bucket.
# S3_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com
# S3_BUCKET=seego-media-dev
# S3_ACCESS_KEY_ID=
# S3_SECRET_ACCESS_KEY=
# MEDIA_PUBLIC_URL=https://pub-<id>.r2.dev
```

> ℹ️ `DATABASE_URL` uses the `db` host because the API runs inside Docker. If you run the API outside Docker, use `localhost` instead.

Create `packages/database/.env` (used by migrations, seeds and Drizzle Studio from your machine):

```env
DATABASE_URL=postgres://admin:password@localhost:5432/seego
```

Create `apps/web/.env`:

```env
VITE_API_URL=http://localhost:3000
```

Copy the other front-end examples:

```bash
cp apps/admin/.env.example apps/admin/.env               # VITE_API_URL=http://localhost:3000
cp apps/mobile/.env.example apps/mobile/.env             # EXPO_PUBLIC_API_URL, EXPO_PUBLIC_WEB_URL, GOOGLE_MAPS_API_KEY
cp apps/landing-page/.env.example apps/landing-page/.env # VITE_API_URL (+ optional PostHog key)
```

> ℹ️ **Mobile:** keep `EXPO_PUBLIC_API_URL=http://localhost:3000`. On a phone or an emulator, the app swaps `localhost` for the IP of the machine serving Expo (`apps/mobile/src/lib/api-url.ts`), so the same `.env` works everywhere. Google sign-in is the exception (Google refuses private IPs): see [`apps/mobile/README.md`](apps/mobile/README.md#authentication).

### 4. Start the Backend Infrastructure (Docker)

Start both the PostgreSQL (PostGIS) database and the Fastify API in the background:

```bash
docker compose up -d --build
```

✅ The Backend API is now running on `http://localhost:3000` (health check: `http://localhost:3000/health`). It runs with `tsx watch` on `apps/api/src` and `packages/database/src`, mounted from your checkout, so your changes reload automatically (by polling, which also works from a Windows checkout).

The API's dependencies are installed **inside the image** (target `dev` of the root `Dockerfile`), never shared with your local `node_modules`, so macOS, Windows and Linux get the same container. Hence:

- after changing a dependency (`package.json` / `pnpm-lock.yaml`), rebuild: `docker compose up -d --build api`;
- after changing `packages/database/src`, restart: `docker compose restart api` (the API imports its build);
- `apps/api/.env` must exist (step 3): Compose refuses to start the API without it. `DATABASE_URL` is forced to the `db` service, whatever the file says.

> ℹ️ **Windows:** the repository is checked out with LF line endings (`.gitattributes`), as Prettier and the Git hooks expect. A clone made before that file existed keeps its CRLF files until Git rewrites them: clone again, or, with no uncommitted work (commit or stash it first), run `git rm --cached -r -q .` then `git reset --hard` (untracked files such as `.env` and `node_modules` are left alone).

### 5. Initialize and Seed the Database

Apply the migrations (SQL files committed in `packages/database/drizzle/`), then inject the discovery content:

```bash
pnpm --filter @seego/database db:migrate
pnpm --filter @seego/database db:seed
```

Only run `db:generate` after changing the Drizzle schema, to create a new migration (see [`packages/database/README.md`](packages/database/README.md)).

> ℹ️ Note on `data.json`: the discovery seed (`discovery.seed.ts`) imports extra locations from `packages/database/data.json` if the file is present. This file is gitignored (large scraped dataset): without it, the seed simply skips this step.

### 6. Run the Frontends

Since the backend is already running via Docker, you only need to start the frontends you are working on.

#### Web App

```bash
pnpm turbo run dev --filter "@seego/web"
```

✅ `http://localhost:5173`

#### Admin (back-office)

```bash
pnpm turbo run dev --filter "@seego/admin"
```

✅ `http://localhost:5175`. Only accounts with the Better Auth `admin` role can sign in: see [`apps/admin/README.md`](apps/admin/README.md#créer-un-administrateur) to promote one.

#### Landing page

```bash
pnpm turbo run dev --filter "@seego/landing-page"
```

✅ `http://localhost:5174`

#### Mobile App

The mobile app needs a development build (fonts and Sign in with Apple are native, so Expo Go does not work). Build and install it on an emulator/simulator or a connected device; this also starts Metro:

```bash
pnpm --filter "@seego/mobile" android   # npx expo run:android
pnpm --filter "@seego/mobile" ios       # npx expo run:ios (macOS only)
```

Rebuild only after changing `app.json` plugins or a native dependency (`npx expo prebuild --clean` from `apps/mobile`). Once the app is installed, you can just start Metro:

```bash
pnpm turbo run dev --filter "@seego/mobile" --ui=tui
```

Platform prerequisites (JDK 17, Windows long paths, ninja version, Google Maps key) are listed in [`apps/mobile/README.md`](apps/mobile/README.md).

---

## 🛡️ Code Quality & Git Workflow

To maintain a high-quality codebase, we enforce formatting and commit conventions automatically using **Husky** and **lint-staged**.

### 1. Auto-formatting on Commit

When you run `git commit`, Husky runs `lint-staged` on the files you modified only: `eslint --fix` (in the workspace that owns the file) on `.ts/.tsx`, then Prettier on `.js/.mjs/.ts/.json/.md`. Auto-fixable errors are fixed and added to your commit.

### 2. Conventional Commits

We use `commitlint`. Your commit messages must follow the Conventional Commits format, or the commit will be rejected.

Format: `<type>(<optional scope>): <description>`

**Common types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`.

_Example:_ `git commit -m "feat(api): add Apple sign-in"`

### 3. Frontend conventions

Web, admin and mobile share the same rules, enforced by ESLint (`featureBoundaries` from `@seego/eslint-config/architecture`):

- Code flows one way: **shared → features → app**. A feature never imports another feature; only route files compose several features.
- Import across folders with the `@/` alias, never `../../`; no barrel `index.ts`.
- API types come from `RouterInputs` / `RouterOutputs` (`@/lib/trpc`), never from relative imports into `apps/api`.
- No hard-coded colours: use the `@seego/ui` tokens.
- UI copy is French and uses "tu".

### 4. CI / CD

- **CI** (`.github/workflows/ci.yml`) runs on every branch except `main`: `format lint build typecheck test` through Turbo.
- **CD** (`.github/workflows/cd.yml`): `main` deploys to production and `develop` to staging. It builds and pushes the API Docker image, backs up the database (production only), applies the Drizzle migrations, triggers the Render deploy, then deploys web and admin to Vercel. If the backup fails, nothing is migrated or deployed.
- **Database backups** (`.github/workflows/db-backup.yml`): encrypted `pg_dump` of production every day and before each production migration (staging is not backed up), kept 30 days in Supabase Storage. Setup and restore procedure: "Backups and restore" in `packages/database/README.md`.
- The landing page is deployed with its own manual workflow (`deploy-landing-page.yml`).

### 5. Pull request labels

Labels and a pinned comment show at a glance what each PR is waiting for. They are set by `.github/workflows/pr-labels.yml` (logic in `.github/scripts/pr-status.cjs`); any label can also be changed by hand. PRs from forks are ignored (the token cannot write).

**Status** (one at a time, set automatically):

| Label                           | Set when                                                                  | Next move |
| ------------------------------- | ------------------------------------------------------------------------- | --------- |
| `statut : en cours`             | The PR is opened as a draft, or converted to draft                        | Author    |
| `statut : à review`             | The PR is opened ready, or marked "Ready for review"                      | Reviewer  |
| `statut : commentée`            | Someone other than the author submits a "Comment" review (no verdict yet) | Author    |
| `statut : changements demandés` | A review is submitted with "Request changes"                              | Author    |
| `statut : à re-review`          | New commits are pushed after "Request changes" or after comments          | Reviewer  |
| `statut : prête à merger`       | A review is submitted with "Approve"                                      | Merge     |

A "Comment" review never replaces a verdict: on a PR that is `changements demandés`, `à re-review` or `prête à merger`, the status stays. The author's own replies in threads and bot reviews are ignored. Status labels (and the alert labels below) are removed when the PR is closed or merged.

To label PRs that were opened before the workflow existed (or to resync them all), run it by hand: **Actions > PR labels > Run workflow**, or `gh workflow run pr-labels.yml`. Each open PR then gets its status from its current state (draft, latest verdict of each reviewer, comments, commits pushed after them), its type, its labels, its size and its pinned comment.

**Set by hand:** `bloquée` (waits for another PR, a decision or an access; stays alongside the status) and `urgent` (review first).

**Alerts** (added and removed automatically, they are the workflow's own):

| Label                    | Present when                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `conflits`               | The PR cannot be merged into its base. GitHub computes this lazily: if still unknown, the label is left as is |
| `PR empilée`             | The base branch is neither `develop` nor `main` (the comment gives the parent PR when it is open)             |
| `CI en échec`            | A check of the head commit failed (the workflow's own job is ignored)                                         |
| `collision de migration` | Another open PR adds a migration with the same number prefix (e.g. two `0013_*.sql`): renumber before merging |

**Size**, one at a time, from additions + deletions without `pnpm-lock.yaml`, `*.gen.ts` and `packages/database/drizzle/meta/`: `taille : S` (< 100), `taille : M` (< 400), `taille : L` (< 1000), `taille : XL` (>= 1000, split it?).

**Set automatically from the PR, never removed by the workflow:**

- Type, from the title (`feat(api): ...` or `Feat/123 - ...`) or else the branch prefix (`feat/123`): `type : feature`, `type : bug`, `type : refacto`, `type : docs`, `type : CI / outillage`.
- Touched apps and packages: `app : api`, `app : web`, `app : mobile`, `app : admin`, `app : landing`, `pkg : database`, `pkg : ui`.
- `migration BDD` when a Drizzle migration (`packages/database/drizzle/*.sql`) is added: review it carefully, the CD applies it on deploy.
- `migration destructive` when a line added to a migration contains `DROP`, `TRUNCATE` or `DELETE FROM`: data can be lost, so a second person reviews it, and the merger checks that the `Backup Database` job of the CD is green before the migration runs.
- `variables d'env` when `apps/api/src/env.ts` or an `.env.example` changes: add the variables on Render / Vercel before merging.

Missing `statut : commentée`, alert and size labels are created by the workflow (with a colour and a description) on its first run.

**Pinned comment.** Each PR gets one comment from the bot (found through the hidden marker `<!-- seego-pr-status -->`, edited in place, never duplicated) with: status, latest verdict of each reviewer, unresolved review threads, CI of the head commit, mergeability, base branch (and parent PR when stacked), size, migrations added, collisions with other PRs, and the Myleston card `T-123` (number taken from the branch `feat/123`, the title `Feat/123 - ...` or `feat(123): ...`). It is refreshed on every PR event, on each review or review comment, and when the `Pipeline CI` workflow completes. Resolving a thread triggers nothing (GitHub Actions has no event for it): the count catches up on the next refresh. Only the `Pipeline CI` workflow is watched: checks from other apps are read but do not trigger a refresh.

**On opening:** the author is assigned when nobody is (no reviewer is requested: the team splits reviews by hand), and a title that does not match `Feat/123 - explication` is renamed from the branch (`feat/123` gives `Feat/123`, `fix/` gives `Fix/`...). A title that already matches is never touched. The explanation is the Myleston card title when the lookup below is configured, otherwise the subject of the PR's first commit without its `feat(123): ` prefix. A branch that does not look like `type/123` keeps its title.

**Myleston lookup (optional).** The script finds the card with `GET https://mcp.myleston.com/kanban/cards/search?q=T-123&status=all` and keeps the result whose key is exactly `T-123`. Its title names the PR, and the pinned comment links the card (`https://myleston.com/tasks?board=<board id>&card=<card id>`) with its column. One call per card and per run; without the configuration below, or when the call fails, the title comes from the first commit and the key is printed without a link. In **Settings > Secrets and variables > Actions**, add:

| Name                 | Kind     | Value                                                                                       |
| -------------------- | -------- | ------------------------------------------------------------------------------------------- |
| `MYLESTON_API_URL`   | Variable | `https://mcp.myleston.com/kanban/cards/search?q={key}&status=all` (`{key}` becomes `T-123`) |
| `MYLESTON_API_TOKEN` | Secret   | Myleston API key (`myl_...`) with the `kanban` scope, sent as `X-API-Key`                   |

Any failure of the call (missing config, HTTP error, unexpected JSON, 10 s timeout) is logged as a warning and falls back to the first commit.

### 6. Versioning & releases

Each app (`api`, `web`, `admin`, `landing-page`, `mobile`) has its own [SemVer](https://semver.org) version in its `package.json`, managed with [Changesets](https://changesets.dev). `packages/*` are not versioned: when one changes, the changeset goes on the apps it affects.

**In every PR to `develop` that changes an app**, add a changeset and commit it with the rest:

```bash
pnpm changeset                # pick the apps, the bump, and write one line for the changelog
pnpm changeset add --empty    # nothing to release (refactor, tooling, tests)
```

| Bump    | When                                                              |
| ------- | ----------------------------------------------------------------- |
| `patch` | Bug fix                                                           |
| `minor` | New feature                                                       |
| `major` | Breaking change (for the API: older mobile versions stop working) |

Never edit a version by hand. Write the summary in English, like the commits. Claude Code proposes the changeset, you validate it.

The CI fails when an app changes without a changeset; it cannot tell when only `packages/*` changed, so think about it.

**To release:**

1. From an up-to-date `develop`, create a branch named `release/<date>` (the CI relies on the `release/` prefix).
2. Run `pnpm changeset version`: it bumps the versions, writes each `CHANGELOG.md` and deletes the changesets.
3. Commit (`chore(release): version packages`) and merge it into `develop` with a PR.
4. Merge `develop` into `main`: the CD deploys, then tags each new version (e.g. `@seego/web@1.2.0`).
5. Landing page: if its version changed, run its deploy workflow by hand.

**Mobile:** a merge into `main` does not update the app on phones, only a store build does. Always build from the release tag, with no local change:

```bash
git fetch --tags
git checkout @seego/mobile@1.2.0
pnpm install
cd apps/mobile
eas build --profile production --platform all
eas submit --profile production --platform all
```

The version comes from `apps/mobile/package.json` (none in `app.json`), and EAS increments the build number.

**Keep the API compatible with the mobile versions already installed:** do not remove or rename a procedure or a returned field, and do not add a required input, while they still use it.

**Asking mobile users to update:** the app sends its version with every tRPC call (`x-seego-mobile-app: ios/1.2.0`). Two settings in `apps/api/src/lib/mobileVersion.ts`, one value per platform, decide what older apps see:

- `MIN_MOBILE_VERSION`: below it, the API refuses the calls and the app only shows an "update required" screen.
- `RECOMMENDED_MOBILE_VERSION`: below it, the home screen shows a banner that can be closed.

The bump says what changed; asking users to update is a separate decision:

| Change                                               | Bump    | Setting to raise             |
| ---------------------------------------------------- | ------- | ---------------------------- |
| Breaks the older apps                                | `major` | `MIN_MOBILE_VERSION`         |
| Security flaw, blocking bug                          | `patch` | `MIN_MOBILE_VERSION`         |
| New feature worth telling users about                | `minor` | `RECOMMENDED_MOBILE_VERSION` |
| Anything else (the stores often update on their own) | any     | none                         |

Forcing an update cuts people off from their trip, sometimes abroad on expensive mobile data: keep it for the first two cases.

**Only raise a setting once the version is available to 100 % of users on that store**, staged rollout included (Google Play does not offer the update to the others). Then ship it in an API release. For a breaking change:

1. Publish the mobile version that no longer needs the old behaviour, and wait for 100 %.
2. In one API PR, remove the old behaviour and raise `MIN_MOBILE_VERSION` to that version, with a `major` changeset on `api`.

Only one version of the API runs at a time: once deployed, it serves every app, old ones included. Mobile 1.1.0 and older never send their version, so the API can neither refuse nor invite them.

**Which mobile versions are in use?** The API logs `Mobile app launched` (and `Mobile app refused`) with the platform and version: search for it in the Render logs.

**Which version is running?** API: `version` in `/health`. Web: profile page. Admin: header. Mobile: settings. Sentry releases carry it too.

---

## 📝 Useful Commands

Thanks to Turborepo, you can run commands from the root to target specific projects.

| Action                         | Command                                                                 |
| ------------------------------ | ----------------------------------------------------------------------- |
| **Start Docker (DB + API)**    | `docker compose up -d --build`                                          |
| **Stop Docker**                | `docker compose down`                                                   |
| **Start the API (no Docker)**  | `pnpm turbo run dev --filter "@seego/api"`                              |
| **Start the Web App**          | `pnpm turbo run dev --filter "@seego/web"`                              |
| **Start the Admin**            | `pnpm turbo run dev --filter "@seego/admin"`                            |
| **Start the Landing page**     | `pnpm turbo run dev --filter "@seego/landing-page"`                     |
| **Start the Mobile App**       | `pnpm turbo run dev --filter "@seego/mobile"`                           |
| **Lint / typecheck / test**    | `pnpm lint` / `pnpm typecheck` / `pnpm test`                            |
| **What CI runs (one package)** | `pnpm turbo run format lint build typecheck test --filter "@seego/api"` |
| **Format the entire project**  | `pnpm format`                                                           |
| **Generate DB migration**      | `pnpm --filter "@seego/database" db:generate`                           |
| **Apply DB migrations**        | `pnpm --filter "@seego/database" db:migrate`                            |
| **Open Drizzle Studio**        | `pnpm --filter "@seego/database" db:studio`                             |
