# syntax=docker/dockerfile:1

# API image, two targets:
# - `runner` (default, last stage): the production image built by the CD. It holds nothing but
#   Node, the compiled API (apps/api/dist), @seego/database's dist and the production dependencies.
#   Migrations are not run from here: the CD applies them (pnpm --filter @seego/database db:migrate).
# - `dev`: the local API of docker-compose.yml (tsx watch, sources mounted from the host).

FROM node:24.24.0-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV TURBO_TELEMETRY_DISABLED=1
# Same versions as packageManager and the root devDependencies (lockfile).
RUN npm install -g pnpm@10.33.2 turbo@2.9.14
WORKDIR /app

# Keeps only the API and the workspace packages it depends on, plus a lockfile cut down to them.
FROM base AS pruner
COPY . .
RUN turbo prune @seego/api --docker

# Every dependency of the API (dev ones included), installed in the image: node_modules never
# come from the host, so a checkout made on macOS, Windows or Linux gives the same result.
FROM base AS deps
# Manifests first: the install layer is reused as long as no dependency changes.
COPY --from=pruner /app/out/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile
COPY --from=pruner /app/out/full/ .

FROM deps AS dev
EXPOSE 3000
# turbo builds @seego/database first (^build), then runs `tsx watch` on the API. Loose env mode:
# turbo passes the variables set by docker-compose.yml (DATABASE_URL, CHOKIDAR_*) on to the task.
CMD ["pnpm", "turbo", "run", "dev", "--filter=@seego/api", "--env-mode=loose"]

FROM deps AS builder
RUN pnpm turbo run build --filter=@seego/api...

# Standalone copy of the API: its package.json, its "files" (dist) and a node_modules with the
# production dependencies only; @seego/database is copied in (its dist only) instead of linked.
# The pnpmfile leaves out packages the API never loads at runtime (see apps/api/docker.pnpmfile.cjs):
# the versions stay those of the lockfile.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter=@seego/api deploy --prod --legacy \
      --pnpmfile=apps/api/docker.pnpmfile.cjs /prod/api

# No pnpm, turbo, sources or devDependencies here.
FROM node:24.24.0-alpine AS runner
ENV NODE_ENV=production
# The API only needs the node binary: npm, npx, yarn and corepack go (lighter, fewer CVEs).
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
      /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
WORKDIR /app

# Files stay owned by root: the API only reads them, and runs as the image's unprivileged user.
COPY --from=builder /prod/api ./

# Last, so a new commit only rebuilds this layer's metadata.
ARG GIT_SHA=unknown
ENV GIT_SHA=$GIT_SHA

USER node
EXPOSE 3000

CMD ["node", "--import", "./dist/instrument.js", "dist/index.js"]
