# syntax=docker/dockerfile:1
# The game as one image (D-183): the server, the players' app and the admin.
#   docker build -t svoyak .                                  for this machine
#   docker buildx build --platform linux/arm64 -t svoyak .    for another kind (the deploy's)
# The apps are built on the builder's own platform — they are the same files everywhere — and
# only the server's runtime on the target's. `dev` is the development container
# (compose.dev.yaml).

ARG NODE_IMAGE=node:24-alpine

# Node and pnpm, the version package.json names.
FROM ${NODE_IMAGE} AS node
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    npm_config_store_dir=/pnpm/store
RUN corepack enable
WORKDIR /repo

# The development container: the repository is mounted, not copied. ffmpeg converts media,
# zip builds the server tests' packs.
FROM node AS dev
RUN apk add --no-cache ffmpeg zip curl

# The players' app and the admin, built where the builder runs.
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS apps
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    npm_config_store_dir=/pnpm/store
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm fetch
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --offline --frozen-lockfile --filter @svoyak/client... --filter @svoyak/admin...
ARG RELEASE=local
# The released version the app names in its corner: the deploy's last tag.
ARG VERSION=
# Only says where the browsers' errors go, so a build argument rather than a secret (D-168).
ARG SENTRY_DSN=
RUN VITE_RELEASE="$RELEASE" VITE_VERSION="$VERSION" VITE_SENTRY_DSN="$SENTRY_DSN" \
    pnpm --filter @svoyak/client --filter @svoyak/admin build
# The maps go to Sentry, so a browser's error points at its line in the source; then they are
# dropped, so the site never hands the source out. Without the token they are only dropped.
ARG SENTRY_URL=https://de.sentry.io
ARG SENTRY_ORG=4511076611784704
ARG SENTRY_PROJECT=4512293918933072
RUN --mount=type=secret,id=sentry_token \
    DIST="packages/client/dist packages/admin/dist"; \
    if [ -s /run/secrets/sentry_token ]; then \
      export SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_token)" SENTRY_URL SENTRY_ORG SENTRY_PROJECT && \
      npx -y @sentry/cli@3.8.0 sourcemaps inject $DIST && \
      npx -y @sentry/cli@3.8.0 sourcemaps upload --release "$RELEASE" $DIST; \
    fi && \
    find $DIST -name '*.map' -delete

# The server's runtime dependencies, installed for the platform the image runs on.
FROM node AS server
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/server/package.json packages/server/
COPY packages/protocol/package.json packages/protocol/
COPY packages/siq/package.json packages/siq/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --filter @svoyak/server...

FROM ${NODE_IMAGE} AS game
RUN apk add --no-cache ffmpeg curl
WORKDIR /app
COPY --from=server /repo ./
COPY tsconfig.base.json ./
COPY packages/siq packages/siq
COPY packages/protocol packages/protocol
COPY packages/server packages/server
# The deploy's own files, so a release can tell whether the machine's copies are still current.
COPY compose.yaml ./
COPY deploy deploy
COPY --from=apps /repo/packages/client/dist packages/client/dist
COPY --from=apps /repo/packages/admin/dist packages/admin/dist
# Its data is mounted at /data; created here, so a fresh volume belongs to the game's user.
# Media is converted in /data/tmp, on disk: the machine's memory is small.
RUN mkdir /data && chown node:node /data
ARG RELEASE=local
# A game that hangs is ended after the freeze limit, for Docker to start it again.
ENV SVOYAK_RELEASE=$RELEASE \
    SVOYAK_FREEZE_LIMIT_SECONDS=30 \
    PORT=7777 \
    HOST=0.0.0.0 \
    SVOYAK_DATA_DIR=/data \
    TMPDIR=/data/tmp \
    SVOYAK_CLIENT_DIR=/app/packages/client/dist \
    SVOYAK_ADMIN_DIR=/app/packages/admin/dist
USER node
WORKDIR /app/packages/server
EXPOSE 7777
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null || exit 1
# One Node process, no tsx launcher in between, so the stop signal reaches the server, which
# pauses and saves every running game on the way down (D-130).
CMD ["sh", "-c", "mkdir -p \"$TMPDIR\" && exec node --import tsx src/main.ts"]
