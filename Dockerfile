# syntax=docker/dockerfile:1

# Plugins to build in: nothing, or "download". Compose takes it from PLUGINS in .env.
ARG PLUGINS=

# ---- Build the frontend ----
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# A plugin is its folder. Those not asked for are gone before the page is built, and the runtime copies what is left.
ARG PLUGINS
RUN set -eu; \
    for dir in plugins/*/; do \
      if [ "$(basename "$dir")" != "$PLUGINS" ]; then rm -r "$dir"; fi; \
    done; \
    npm run build

# ---- Runtime: Node + ffmpeg, and one stage for each plugin with the programs it needs ----
# Docker only builds the stage that is asked for. Do not copy from an empty stage instead: its build cache takes that for
# the copy with the programs, and then they are in an image that should not have them.
FROM node:24-slim AS runtime-none
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates ffmpeg \
 && rm -rf /var/lib/apt/lists/*

# yt-dlp standalone binary (no Python needed), verified against the release checksums
FROM node:24-slim AS yt-dlp
ARG TARGETARCH
# "latest" or a release tag such as 2025.01.15 (pin for reproducible builds)
ARG YTDLP_VERSION=latest
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*
RUN set -eux; \
    case "${TARGETARCH:-amd64}" in \
      amd64) asset=yt-dlp_linux ;; \
      arm64) asset=yt-dlp_linux_aarch64 ;; \
      *) echo "unsupported arch ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    if [ "$YTDLP_VERSION" = "latest" ]; then base=https://github.com/yt-dlp/yt-dlp/releases/latest/download; \
    else base=https://github.com/yt-dlp/yt-dlp/releases/download/$YTDLP_VERSION; fi; \
    cd /tmp; \
    curl -fsSL -o "$asset" "$base/$asset"; \
    curl -fsSL -o SHA2-256SUMS "$base/SHA2-256SUMS"; \
    grep " $asset\$" SHA2-256SUMS | sha256sum -c -; \
    install -m 0755 "$asset" /usr/local/bin/yt-dlp; \
    rm -f "$asset" SHA2-256SUMS; \
    yt-dlp --version

FROM runtime-none AS runtime-download
COPY --from=yt-dlp /usr/local/bin/yt-dlp /usr/local/bin/yt-dlp
# Deno: the JavaScript runtime yt-dlp uses to solve YouTube challenges
COPY --from=denoland/deno:bin /deno /usr/local/bin/deno

# An error on the next line means that PLUGINS (in .env) names a plugin that does not exist. There is: download.
FROM runtime-${PLUGINS:-none}
WORKDIR /app
COPY package.json ./
COPY lib ./lib
COPY server ./server
COPY --from=build /app/plugins ./plugins
COPY --from=build /app/dist ./dist

RUN mkdir /downloads /data /backups && chown node:node /downloads /data /backups
USER node
ENV NODE_ENV=production \
    PORT=8080 \
    HOST=0.0.0.0 \
    DOWNLOAD_DIR=/downloads \
    STATIC_DIR=/app/dist \
    XDG_CACHE_HOME=/tmp/cache \
    DENO_DIR=/tmp/deno
EXPOSE 8080
VOLUME ["/downloads", "/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=1s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server/index.ts"]
