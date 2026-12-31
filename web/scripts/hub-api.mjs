// Fetches the hub's API files (openapi.json, openapi.agent.json, live.schema.json, live.md, wire/fixtures/) into web/. The hub publishes
// them to the public repository Spanwire/api (Spanwire/spanwire#706); this repository keeps no copy of them. Every run takes the newest
// main, or with SPANWIRE_API_DIR the files of that folder, laid out like Spanwire/api. A run that fails leaves none of them behind.
// It imports only Node's own modules, so the apps' tests can run it too (native/src-tauri/src/door.rs).
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const REPOSITORY = "Spanwire/api";
const FILES = ["openapi.json", "openapi.agent.json", "live.schema.json", "live.md", "wire/fixtures"];
const WEB = join(import.meta.dirname, "..");

/** The body of a successful GET; anything else throws. */
async function get(fetcher, url) {
  const res = await fetcher(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) {
    throw new Error(`${url} answered ${res.status}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Downloads the newest main into `into`. The commit comes from git's own ref listing, which is never cached, and the archive is that
 * commit's, so no cache in between can give an older state. Neither needs git, a credential or GitHub's rate-limited API.
 */
async function download(fetcher, into) {
  const refs = await get(fetcher, `https://github.com/${REPOSITORY}.git/info/refs?service=git-upload-pack`);
  const commit = /([0-9a-f]{40}) refs\/heads\/main\n/.exec(refs.toString())?.[1];
  if (!commit) {
    throw new Error(`${REPOSITORY} has no branch main`);
  }
  const archive = join(into, "api.tar.gz");
  writeFileSync(archive, await get(fetcher, `https://codeload.github.com/${REPOSITORY}/tar.gz/${commit}`));
  execFileSync("tar", ["-xzf", "api.tar.gz", "--strip-components=1"], { cwd: into });
  return `${REPOSITORY} ${commit}`;
}

/** Replaces the API files under `to` with those of the folder `from`, else with the newest of Spanwire/api; says where they are from. */
export async function fetchHubApi({ to = WEB, from = process.env.SPANWIRE_API_DIR, fetcher = fetch } = {}) {
  for (const file of FILES) {
    rmSync(join(to, file), { recursive: true, force: true });
  }
  const temp = from ? null : mkdtempSync(join(tmpdir(), "spanwire-api-"));
  try {
    const source = temp ?? resolve(from);
    const origin = temp ? await download(fetcher, temp) : source;
    const missing = FILES.filter(file => !existsSync(join(source, file)));
    if (missing.length) {
      throw new Error(`${origin} lacks ${missing.join(", ")}`);
    }
    for (const file of FILES) {
      cpSync(join(source, file), join(to, file), { recursive: true });
    }
    return origin;
  } finally {
    if (temp) {
      rmSync(temp, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`The hub's API files: ${await fetchHubApi()}`);
}
