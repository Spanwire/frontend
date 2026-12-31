# CLAUDE.md

Spanwire's apps: the web UI of this repository (`../web`) bundled in a Tauri app (Rust), with this machine's stations over their local doors. Decided in Spanwire/spanwire's ADR 0069; issues live in Spanwire/spanwire (map #305), not here. The commands run in this folder, after `npm ci` in `../web` and here. Read README.md first.

## Commands

```sh
npm ci
npm run ui                                      # the web UI's app build, ../web/dist-native; cargo needs it once, npm run build makes it anew
npm run build                                   # the macOS app, unsigned
npm run build:linux                             # the .deb, on Linux
(cd src-tauri && cargo test)                    # the door client against the hub's wire fixtures (fetched by the test; web/README.md), the hub client against a fake hub
git tag -a vX.Y.Z -m "<headline>" origin/main    # then push the tag: releases the web image and the apps (README, Releasing)
node --test scripts/*.test.mjs              # the release's scripts
node --test src-tauri/src/*.test.mjs        # the bridge's live streams against a fake of Tauri's IPC; that the app logs nothing
npm run acceptance                              # the app with its web UI in a window against a fake hub (#318): sign-in, the Sessions page live, no token in the page
(cd src-tauri && cargo clippy --all-targets -- -D warnings)
npm run format                                  # Prettier and cargo fmt (format:check in CI)
```

Rust comes from Homebrew's rustup: `export PATH="$(brew --prefix rustup)/bin:$PATH"`.

## Rules that break things when missed

- The web view shows only the bundled pages (`bundled()` in `main.rs`); never load the hub's pages or any remote URL into it, and grant no capability to a remote origin. That is what keeps local stations' data from the hub's code (ADR 0065, 0069).
- No token in the page: the token stays in `hub.rs` and the keychain; the page reaches only `/api/v1` through `hub_request` and `/api/live` through `hub_stream_open`, never another path of the hub; the one exception is `GET /version.json`, the deployed web UI's version (ADR 0144).
- The app bundles `../web/dist-native`, built from the same commit and never committed (ADR 0144). The release builds it in a job without secrets.
- The app logs nothing, so no local station's data ends up in a log: no log crate or plugin, no print outside the acceptance build's reports, no `console` in the bridge (`no-logs.test.mjs`).
- The `acceptance` feature (tokens in memory, no browser, `acceptance/driver.js` injected into every page, the `acceptance_report` command) is for `npm run acceptance` only, never a release build.
- Public platform APIs only (no `macOSPrivateApi`, no transparent window), so the App Store stays possible.
- The app adds no styles to the web UI: its look inside the app is the web UI's own CSS under `html.spanwire-native`.
- The local door's fixtures are the hub's `wire/fixtures/local`, from `Spanwire/api`: the Rust tests fetch them into `../web/wire/` (`../web/scripts/hub-api.mjs`, `SPANWIRE_API_DIR` as in web/README.md). No copy is committed; the hub owns the wire, so a change goes there first.
- Branches and commits are named as in the rest of the repository (`../CLAUDE.md`).
