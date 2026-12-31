// Fetches the hub's API files (openapi.json, openapi.agent.json, live.schema.json, live.md, wire/fixtures/) into web/. The hub publishes
// them to the public repository Spanwire/api (Spanwire/spanwire#706); this repository keeps no copy of them. Every run asks for the newest
// main, or with SPANWIRE_API_DIR takes the files of that folder, laid out like Spanwire/api (and touches no cache). A run that fails leaves
// none of them behind.
//
// The last download is kept in the user's cache folder (cacheRoot()), outside the repository: a run whose main is the cached commit takes it
// from there. When GitHub can't be reached at all (no HTTP answer: DNS, connection, TLS, timeout), a developer's computer takes the cached
// commit with a warning; CI (CI set, as GitHub Actions does in every workflow) and the image's build (Dockerfile sets CI) fail instead. An
// HTTP error answer, a main that can't be found, a broken archive or one that lacks a file is never "offline": that fails everywhere.
// It imports only Node's own modules, so the apps' tests can run it too (native/src-tauri/src/door.rs).
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const REPOSITORY = "Spanwire/api";
const FILES = ["openapi.json", "openapi.agent.json", "live.schema.json", "live.md", "wire/fixtures"];
const WEB = join(import.meta.dirname, "..");
const MANIFEST = "manifest.json";
const CURRENT = "current";

/** GitHub gave no HTTP answer at all: the only failure a developer's computer may answer with the cached download. */
export class Unreachable extends Error {}

/** Where the user's caches go: ~/Library/Caches on a Mac, %LOCALAPPDATA% on Windows, else $XDG_CACHE_HOME or ~/.cache. */
export function cacheRoot(env = process.env, platform = process.platform) {
  const bases = {
    darwin: () => join(homedir(), "Library", "Caches"),
    win32: () => env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"),
  };
  const base = bases[platform]?.() ?? (env.XDG_CACHE_HOME || join(homedir(), ".cache"));
  return join(base, "spanwire", "hub-api");
}

/** Whether this run is CI's (any CI value but "", "0" and "false"): there an old copy is never taken. */
export function isCI(env = process.env) {
  const ci = (env.CI ?? "").trim().toLowerCase();
  return ci !== "" && ci !== "0" && ci !== "false";
}

/** The body of a successful GET; no answer at all throws Unreachable, an answer other than 2xx a plain Error. */
async function get(fetcher, url) {
  let body;
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) {
      body = new Error(`${url} answered ${res.status}`);
    } else {
      body = Buffer.from(await res.arrayBuffer());
    }
  } catch (error) {
    throw new Unreachable(`${url} could not be reached: ${error.cause?.code ?? error.cause?.message ?? error.message}`, { cause: error });
  }
  if (body instanceof Error) {
    throw body;
  }
  return body;
}

/** The commit main is at, from git's own ref listing: never cached, and needs no git, credential or GitHub's rate-limited API. */
async function newestCommit(fetcher) {
  const refs = await get(fetcher, `https://github.com/${REPOSITORY}.git/info/refs?service=git-upload-pack`);
  const commit = /([0-9a-f]{40}) refs\/heads\/main\n/.exec(refs.toString())?.[1];
  if (!commit) {
    throw new Error(`${REPOSITORY} has no branch main`);
  }
  return commit;
}

/** Every file under `folder` (relative, with /), sorted. */
function walk(folder, under = folder) {
  return readdirSync(folder, { withFileTypes: true })
    .flatMap(entry => (entry.isDirectory() ? walk(join(folder, entry.name), under) : [relative(under, join(folder, entry.name)).split("\\").join("/")]))
    .sort();
}

const sha256 = file => createHash("sha256").update(readFileSync(file)).digest("hex");

/** The cached download, if whole: the commit `current` names, with every file the manifest lists and nothing changed. Else null. */
function readCache(cache) {
  try {
    const commit = readFileSync(join(cache, CURRENT), "utf8").trim();
    if (!/^[0-9a-f]{40}$/.test(commit)) {
      return null;
    }
    const folder = join(cache, commit);
    const manifest = JSON.parse(readFileSync(join(folder, MANIFEST), "utf8"));
    const files = walk(join(folder, "files"));
    const listed = Object.keys(manifest.files ?? {}).sort();
    const whole =
      manifest.commit === commit &&
      JSON.stringify(files) === JSON.stringify(listed) &&
      FILES.every(file => existsSync(join(folder, "files", file))) &&
      files.every(file => sha256(join(folder, "files", file)) === manifest.files[file]);
    return whole ? { commit, folder: join(folder, "files"), downloadedAt: new Date(manifest.downloadedAt) } : null;
  } catch {
    return null;
  }
}

/** Unpacks `commit`'s archive in `staging` and lays out its API files with their manifest in `staging`/entry; says where that is. */
function unpack(staging, archive, commit, now) {
  const unpacked = join(staging, "unpacked");
  mkdirSync(unpacked);
  try {
    execFileSync("tar", ["-xzf", archive, "--strip-components=1", "-C", unpacked], { stdio: "pipe" });
  } catch (error) {
    throw new Error(`${REPOSITORY} ${commit}: the archive is broken (${String(error.stderr ?? error.message).trim()})`);
  }
  const missing = FILES.filter(file => !existsSync(join(unpacked, file)));
  if (missing.length) {
    throw new Error(`${REPOSITORY} ${commit} lacks ${missing.join(", ")}`);
  }
  const entry = join(staging, "entry");
  for (const file of FILES) {
    cpSync(join(unpacked, file), join(entry, "files", file), { recursive: true });
  }
  const files = Object.fromEntries(walk(join(entry, "files")).map(file => [file, sha256(join(entry, "files", file))]));
  writeFileSync(join(entry, MANIFEST), JSON.stringify({ commit, downloadedAt: now().toISOString(), files }, null, 2));
  return entry;
}

/** Downloads `commit`'s archive and makes it the cache: written beside the cache, then renamed into place, so no half of it is ever read. */
async function download(fetcher, cache, commit, now) {
  mkdirSync(cache, { recursive: true });
  const staging = mkdtempSync(join(cache, ".staging-"));
  try {
    const archive = join(staging, "api.tar.gz");
    writeFileSync(archive, await get(fetcher, `https://codeload.github.com/${REPOSITORY}/tar.gz/${commit}`));
    const entry = unpack(staging, archive, commit, now);
    rmSync(join(cache, commit), { recursive: true, force: true });
    renameSync(entry, join(cache, commit));
    const pointer = join(cache, `.${CURRENT}-${randomUUID()}`);
    writeFileSync(pointer, `${commit}\n`);
    renameSync(pointer, join(cache, CURRENT));
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  for (const name of readdirSync(cache)) {
    if (name !== CURRENT && name !== commit && !name.startsWith(".")) {
      rmSync(join(cache, name), { recursive: true, force: true });
    }
  }
  return readCache(cache) ?? fail(`the cache in ${cache} could not be read back`);
}

function fail(message) {
  throw new Error(message);
}

/** "3 days", "5 hours", "12 minutes": how long ago `then` was. */
export function age(then, now) {
  const minutes = Math.max(0, Math.round((now - then) / 60_000));
  let [n, unit] = [minutes, "minute"];
  if (minutes >= 2 * 24 * 60) {
    [n, unit] = [Math.round(minutes / 1440), "day"];
  } else if (minutes >= 120) {
    [n, unit] = [Math.round(minutes / 60), "hour"];
  }
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** The newest main, from the cache when it holds that commit; on a developer's computer without GitHub, the cached one with a warning. */
async function newest({ fetcher, cache, mayFallBack, now, warn }) {
  try {
    const commit = await newestCommit(fetcher);
    const cached = readCache(cache);
    if (cached?.commit === commit) {
      return { origin: `${REPOSITORY} ${commit} (cached)`, folder: cached.folder };
    }
    return { origin: `${REPOSITORY} ${commit}`, folder: (await download(fetcher, cache, commit, now)).folder };
  } catch (error) {
    const cached = error instanceof Unreachable && mayFallBack ? readCache(cache) : null;
    if (!cached) {
      throw error;
    }
    warn(
      `WARNING: ${error.message}. Using the cached ${REPOSITORY} ${cached.commit}, downloaded ${age(cached.downloadedAt, now())} ago ` +
        `(${cached.downloadedAt.toISOString()}); main may be newer. CI never does this.`,
    );
    return { origin: `${REPOSITORY} ${cached.commit} (cached, GitHub unreachable)`, folder: cached.folder };
  }
}

/**
 * Replaces the API files under `to` with those of the folder `from`, else with the newest of Spanwire/api; says where they are from.
 * `mayFallBack` (off in CI) lets a run that can't reach GitHub take the cached download.
 */
export async function fetchHubApi({
  to = WEB,
  from = process.env.SPANWIRE_API_DIR,
  fetcher = fetch,
  cache = cacheRoot(),
  mayFallBack = !isCI(),
  now = () => new Date(),
  warn = message => console.warn(message),
} = {}) {
  for (const file of FILES) {
    rmSync(join(to, file), { recursive: true, force: true });
  }
  const { origin, folder } = from ? { origin: resolve(from), folder: resolve(from) } : await newest({ fetcher, cache, mayFallBack, now, warn });
  const missing = FILES.filter(file => !existsSync(join(folder, file)));
  if (missing.length) {
    throw new Error(`${origin} lacks ${missing.join(", ")}`);
  }
  try {
    for (const file of FILES) {
      cpSync(join(folder, file), join(to, file), { recursive: true });
    }
  } catch (error) {
    for (const file of FILES) {
      rmSync(join(to, file), { recursive: true, force: true });
    }
    throw error;
  }
  return origin;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`The hub's API files: ${await fetchHubApi()}`);
}
