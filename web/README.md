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

`npm run generate` fetches the newest `main` of `Spanwire/api` (`scripts/hub-api.mjs`, no credential needed) and writes `client/hub-types.ts` from it. `npm run dev`, `build`, `build:native`, `typecheck`, `test` and `test:e2e` run it first, so they need the network, and fail when the fetch fails. The image's build fetches them too (`Dockerfile`).

With `SPANWIRE_API_DIR` set to a folder laid out like `Spanwire/api`, the files come from there instead: the hub's CI tests its pull requests that way, and so does a change that spans both repositories. For the image: `docker build --build-context api="$SPANWIRE_API_DIR" web`.

The e2e tests run against the hub image (`ghcr.io/spanwire/spanwire:main`, or `SPANWIRE_HUB_IMAGE`) in Docker.
