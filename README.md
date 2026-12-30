# Spanwire's front end

| Folder                        | What it is                                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| [`web/`](web/README.md)       | the web UI: a client-side React app that knows the hub only from its API, with its own Caddy image (`ghcr.io/spanwire/web`) |
| [`native/`](native/README.md) | the apps for Mac and iPhone, built on Linux too, which bundle that web UI                                                   |

Licensed AGPL-3.0-only; contributions need the [CLA](CLA.md) ([CONTRIBUTING.md](CONTRIBUTING.md)).

## Releasing

One tag releases everything from the same commit (Spanwire ADR 0144): the web image (`X.Y.Z`, `X.Y`, `latest`), the Mac app with its Homebrew cask, and the iPhone app's upload to TestFlight.

```sh
git tag -a vX.Y.Z -m "<headline>" origin/main && git push origin vX.Y.Z
```

The Mac app and the upload wait for the owner's approval; [native/README.md](native/README.md#releasing) says what they need once. A release deploys nothing: whoever runs a server updates it. Every build carries its commit in `version.json`, and the apps say when they and the server differ.
