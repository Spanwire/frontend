# The web UI

A client-side React app that knows the hub only from its API, served by its own Caddy image (`ghcr.io/spanwire/web`) and bundled by the apps in [`../native`](../native/README.md).

## Running it

The image serves the built UI on port 3000 and sends the hub's paths (`Caddyfile`, `@hub`) to the hub at `SPANWIRE_HUB_ADDRESS` (default `hub:3001`), so both are one origin:

```yaml
web:
  image: ghcr.io/spanwire/web:main
  environment:
    SPANWIRE_HUB_ADDRESS: hub:3001
  ports: ["3000:3000"]
```

## The hub's API

The UI is written against the hub's descriptions: `openapi.json` and `openapi.agent.json` (REST), `live.schema.json` and `live.md` (the live streams) and `wire/fixtures/` (the stations' wire, which the fake stations of the tests speak). The hub is their only source: it publishes them to the public repository [`Spanwire/api`](https://github.com/Spanwire/api), and this repository keeps no copy (Spanwire/spanwire#706).

`npm run generate` fetches the newest `main` of `Spanwire/api` (`scripts/hub-api.mjs`, no credential needed) and writes `client/hub-types.ts` from it. `npm run dev`, `build`, `build:native`, `typecheck`, `test` and `test:e2e` run it first. The image's build fetches them too (`Dockerfile`).

Every run asks GitHub which commit `main` is at. The last download is kept in your cache folder, outside the repository (`~/Library/Caches/spanwire/hub-api` on a Mac, `$XDG_CACHE_HOME/spanwire/hub-api` or `~/.cache/spanwire/hub-api` on Linux, `%LOCALAPPDATA%\spanwire\hub-api` on Windows): when it holds that commit, nothing is downloaded; otherwise the new download replaces it. It is written beside the cache and renamed into place, and each file is checked against the download's checksums before use, so a half-written or changed cache is never taken. Deleting the folder is always safe.

When GitHub doesn't say which commit `main` is at (no answer: name lookup, connection or a timeout), a developer's computer takes the cached download and warns, naming its commit and how old it is; without a cache the run fails. A certificate that isn't trusted, an HTTP error answer (a 404 or a 500), a ref listing without `main`, and an archive that can't be downloaded, is broken or lacks a file are not being offline: the run fails everywhere and never falls back. Certificates are checked against the system's trusted CAs too (`--use-system-ca`), so a company's own CA works once the computer trusts it. CI never falls back: with `CI` set (GitHub Actions sets it in every workflow, so the checks, the apps' builds, TestFlight and the releases all have it, and the image's `Dockerfile` sets it itself) the run fails instead. To try that locally: `CI=true npm run generate`.

With `SPANWIRE_API_DIR` set to a folder laid out like `Spanwire/api`, the files come from there instead, and the cache is neither read nor written: the hub's CI tests its pull requests that way, and so does a change that spans both repositories. For the image: `docker build --build-context api="$SPANWIRE_API_DIR" web`.

The e2e tests run against the hub image (`ghcr.io/spanwire/spanwire:main`, or `SPANWIRE_HUB_IMAGE`) in Docker.
