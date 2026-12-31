# The web image, ghcr.io/spanwire/web (#316; Spanwire ADR 0073): the UI's built files (vite build) behind Caddy, which also sends the hub's paths to the hub (Caddyfile).
# It replaces the pages' Next.js server and the proxy in front of both. The Node major moves here and in .nvmrc together.
# The hub's API files (Spanwire/spanwire#706). ADD asks Spanwire/api for main's commit on every build, so no cached layer serves an older
# one, and fails when it can't. `--build-context api=<folder>` takes them from a folder instead.
FROM scratch AS api
ADD https://github.com/Spanwire/api.git#main /

FROM node:26-trixie-slim AS build
# An image is never built from an old copy of the API files: CI turns off scripts/hub-api.mjs's offline fallback, whoever builds it.
ENV CI=true
WORKDIR /app
COPY package.json package-lock.json .npmrc* ./
RUN npm ci --ignore-scripts
COPY . .
# version.json (Spanwire/spanwire#694): the build sees no .git, so CI says which commit this is; without them the image has none.
ARG SPANWIRE_WEB_COMMIT
ARG SPANWIRE_WEB_COMMITTED_AT
COPY --from=api / /api
RUN SPANWIRE_API_DIR=/api npm run build

FROM caddy:2
# The package page names its source repository from this label.
LABEL org.opencontainers.image.source="https://github.com/Spanwire/web"
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 3000
