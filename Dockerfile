# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=proxy-ca,target=/tmp/proxy-ca.pem \
    if [ -f /tmp/proxy-ca.pem ]; then export NODE_EXTRA_CA_CERTS=/tmp/proxy-ca.pem; fi; \
    npm ci --no-audit --no-fund
FROM deps AS build
COPY . .
RUN npm run build
# Keep the existing migration implementation available to the standalone runner.
RUN ./node_modules/.bin/esbuild scripts/staging-migrate.ts --bundle --platform=node --format=esm \
    --banner:js='import {createRequire} from "node:module";const require=createRequire(import.meta.url);' \
    --outfile=scripts/staging-migrate.mjs
FROM base AS media
COPY --from=mwader/static-ffmpeg:7.1.1@sha256:11a44711684c0b9f754c047dcd64235b8b52deab251bd0e0a86f22faa160749c /ffmpeg /ffprobe /usr/local/bin/
FROM media AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 UPLOAD_DIR=/app/uploads
RUN mkdir -p /app/uploads /var/staging-private && chmod 700 /var/staging-private && chown node:node /app/uploads /var/staging-private
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build /app/scripts/staging-migrate.mjs /app/scripts/staging-env.sh ./scripts/
COPY --from=build /app/scripts/migrations ./scripts/migrations
USER node
EXPOSE 3000
CMD ["node","server.js"]
FROM deps AS tools
COPY --from=media /usr/local/bin/ff* /usr/local/bin/
RUN mkdir -p /app/uploads /var/staging-private && chmod 700 /var/staging-private && chown node:node /app/uploads /var/staging-private
COPY --chown=node:node . .
ENV NODE_ENV=production
USER node
CMD ["npm","run","worker"]

FROM tools AS android
USER root
RUN apt-get update && apt-get install -y --no-install-recommends python3 openjdk-17-jdk-headless unzip && rm -rf /var/lib/apt/lists/*
RUN java -version && jarsigner -help >/dev/null && keytool -help >/dev/null && python3 --version
USER node
CMD ["node","--import","tsx","scripts/android-worker.ts"]
