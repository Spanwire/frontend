# CLAUDE.md

Spanwire's front end, one repository and one release (Spanwire ADR 0144): the web UI in `web/` (React) and the apps that bundle it in `native/` (Tauri, Rust). Each has its own `CLAUDE.md` with its commands and rules: read the one you work in. The hub (sign-in, `/api/v1`, `/mcp`, `/api/live`, the stations' wire) is closed and lives in `Spanwire/spanwire`, with Spanwire's decisions (`docs/adr/`), the domain model and the glossary (`CONTEXT.md` here is a copy).

Before designing anything, read where Spanwire is heading and what it stands for: `docs/vision.md` and `docs/values.md` in `Spanwire/docs` (https://docs.spanwire.app/vision/).

Clone with `--recurse-submodules` (the brand lives in `web/brand/`, a submodule).

```sh
git tag -a vX.Y.Z -m "<headline>" origin/main    # then push the tag: releases the web image and the apps (README, Releasing)
```

## Rules that break things when missed

- The UI and the apps meet only at the bridge, `window.spanwireNative` (`native/src-tauri/src/bridge.js`): `web/` imports nothing from `native/`, and `native/` takes only the built `web/dist-native/`. A change of the bridge changes both sides in one pull request.

## Conventions

- Decisions go into Spanwire's ADRs (`Spanwire/spanwire`, `docs/adr/`); issues into `Spanwire/spanwire`.
- Branches and commits are named after the issue: `spanwire-<n>-<slug>`, `SPANWIRE #<n>: <summary>`.
- Markdown is unwrapped: one physical line per paragraph.
