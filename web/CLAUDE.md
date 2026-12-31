# CLAUDE.md

Spanwire's web UI: a client-side React app (Vite, TanStack Router; `app/`, `components/`, `client/`) that knows the hub only from its API (Spanwire ADR 0073). It runs in a browser, behind this folder's Caddy image (`Dockerfile`, `Caddyfile`, `ghcr.io/spanwire/web`), and in the apps in `../native`, which bundle `npm run build:native`. Pages, languages and the shell are in the `frontend` skill, the e2e tests in the `e2e` skill. The commands run in this folder.

## Commands

Clone with `--recurse-submodules` (the brand lives in `brand/`, a submodule).

```sh
npm run dev               # Vite on :5173; the hub's paths go to the hub at SPANWIRE_HUB_URL (default http://localhost:3001)
npm run lint              # ESLint, with the layer rules and Teamscale's mirrored rules
npm run format            # Prettier (format:check in CI)
npm run typecheck
npm test                  # Vitest: hooks against a fake hub, components, the hub client
npm run build             # dist/, what the web image serves; npm run build:native → dist-native/ for the app
npm run generate          # fetches the hub's API files and writes client/hub-types.ts; dev, build, typecheck and the tests run it first
npm run test:e2e          # Playwright: the hub image, Postgres and Mailpit in Docker (e2e/compose.yaml), the built UI in front
```

## Rules that break things when missed

- The UI imports nothing of the hub: it calls it through `client/hub.ts`, and only from `.ts` hooks, never a `.tsx` component (ESLint enforces it).
- `openapi.json`, `openapi.agent.json`, `live.schema.json`, `live.md`, `wire/fixtures/` and `client/hub-types.ts` are not in git: every `npm run` that needs them fetches the newest from `Spanwire/api` first (README, "The hub's API"), so run tests and builds through `npm run`, not `npx`. The last download stays in the user's cache folder (never in the repository) and is reused when `main` is still at its commit; a developer's computer that can't reach GitHub takes it with a warning. CI never falls back: it is off wherever `CI` is set, which every GitHub workflow and the `Dockerfile` do, so a new build path (a workflow, an image) must run with `CI` set too. Never edit or commit them: a change is made in the hub (`Spanwire/spanwire`), and `SPANWIRE_API_DIR` points at its output meanwhile.
- The Caddyfile's `@hub` paths are the hub's (`HUB_PATHS` in Spanwire's `backend/hub/paths.ts`); Vite's proxy reads them from there.
- UI text comes from `components/copy/en.ts` and `de.ts`, never inline.
- next-app-kit is never patched here: what it lacks is an issue on `Marceltov/next-app-kit` and an ADR on the workaround (ADR 0074).
