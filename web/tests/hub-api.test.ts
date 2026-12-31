// The hub's API files are never kept in the repository, only fetched (Spanwire/spanwire#706, scripts/hub-api.mjs): the newest main of
// Spanwire/api or SPANWIRE_API_DIR's folder, and a run that fails leaves none behind that a build could take instead. The last download is
// cached outside the repository; only a developer's computer that can't reach GitHub takes an older one from there.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error: a plain module without types
import { age, cacheRoot, fetchHubApi, isCI } from "@/scripts/hub-api.mjs";

const FILES = ["openapi.json", "openapi.agent.json", "live.schema.json", "live.md", "wire/fixtures/hello.json"];
const COMMIT = "0123456789012345678901234567890123456789";

const TARBALL = "api.tar.gz";
const UNREACHABLE = "could not be reached";
const OTHER = "fedcba9876543210fedcba9876543210fedcba98";

let root: string;
let to: string;
let cache: string;

/** Writes every API file under `folder`, each saying `text`. */
function publish(folder: string, text: string) {
  mkdirSync(join(folder, "wire/fixtures"), { recursive: true });
  for (const file of FILES) {
    writeFileSync(join(folder, file), text);
  }
}

const read = (file: string) => readFileSync(join(to, file), "utf8");
const present = () => FILES.filter(file => existsSync(join(to, file)));

/** An archive of Spanwire/api whose files each say `text`, as codeload's bytes. */
function archive(text: string, without?: string) {
  const folder = mkdtempSync(join(root, "archive-"));
  publish(join(folder, "api-main"), text);
  if (without) {
    rmSync(join(folder, "api-main", without));
  }
  execFileSync("tar", ["-czf", TARBALL, "api-main"], { cwd: folder });
  return readFileSync(join(folder, TARBALL));
}

/** How fetch rejects when it gets no answer. */
const noAnswer = (code: string) => new TypeError("fetch failed", { cause: Object.assign(new Error(code), { code }) });

/** GitHub as a fake: main at `commit`, each commit's archive from `archives`; `down` makes every request fail without an answer. */
function github({ commit = COMMIT, archives = {} as Record<string, Buffer | Response | Error>, down = false } = {}) {
  return vi.fn(async (url: string) => {
    if (down) {
      throw noAnswer("ENOTFOUND");
    }
    if (url.includes("info/refs")) {
      return new Response(`003f${commit} refs/heads/main\n0000`);
    }
    const body = archives[url.split("/").pop()!];
    if (body instanceof Error) {
      throw body;
    }
    if (body instanceof Response) {
      return body;
    }
    return body ? new Response(new Uint8Array(body)) : new Response("", { status: 404 });
  });
}

/** fetchHubApi from Spanwire/api with a temporary cache, as on a developer's computer unless told otherwise. */
const run = (fetcher: ReturnType<typeof github>, opts: Record<string, unknown> = {}) =>
  fetchHubApi({ to, from: "", fetcher, cache, mayFallBack: true, warn: vi.fn(), ...opts });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "hub-api-test-"));
  to = join(root, "web");
  cache = join(root, "cache");
  publish(to, "old");
  writeFileSync(join(to, "wire/fixtures/removed.json"), "old");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("the hub's API files", () => {
  it("come from the folder given, replacing what was there", async () => {
    publish(join(root, "api"), "new");
    await fetchHubApi({ to, from: join(root, "api"), fetcher: vi.fn() });
    expect(FILES.map(read)).toEqual(FILES.map(() => "new"));
    expect(existsSync(join(to, "wire/fixtures/removed.json"))).toBe(false);
  });

  it("come from the commit Spanwire/api's main is at", async () => {
    publish(join(root, "archive/api-main"), "newest");
    execFileSync("tar", ["-czf", TARBALL, "-C", "archive", "api-main"], { cwd: root });
    const fetcher = vi.fn(async (url: string) =>
      url.includes("info/refs") ? new Response(`003f${COMMIT} refs/heads/main\n0000`) : new Response(new Uint8Array(readFileSync(join(root, TARBALL)))),
    );
    expect(await fetchHubApi({ to, from: "", fetcher, cache })).toBe(`Spanwire/api ${COMMIT}`);
    expect(fetcher.mock.calls[1]![0]).toBe(`https://codeload.github.com/Spanwire/api/tar.gz/${COMMIT}`);
    expect(FILES.map(read)).toEqual(FILES.map(() => "newest"));
  });

  it("are gone, not old, when the fetch fails", async () => {
    const fetcher = async () => new Response("", { status: 503 });
    await expect(fetchHubApi({ to, from: "", fetcher, cache })).rejects.toThrow("answered 503");
    expect(FILES.filter(file => existsSync(join(to, file)))).toEqual([]);
  });

  it("from a folder touch no cache", async () => {
    publish(join(root, "api"), "new");
    await fetchHubApi({ to, from: join(root, "api"), fetcher: vi.fn(), cache });
    expect(existsSync(cache)).toBe(false);
  });

  it("are all asked for: a folder that lacks one fails", async () => {
    publish(join(root, "api"), "new");
    rmSync(join(root, "api/live.md"));
    await expect(fetchHubApi({ to, from: join(root, "api"), fetcher: vi.fn() })).rejects.toThrow("lacks live.md");
    expect(FILES.filter(file => existsSync(join(to, file)))).toEqual([]);
  });
});

describe("the cache of the last download", () => {
  it("serves main without downloading when it holds main's commit", async () => {
    await run(github({ archives: { [COMMIT]: archive("first") } }));
    const fetcher = github();
    expect(await run(fetcher)).toBe(`Spanwire/api ${COMMIT} (cached)`);
    expect(fetcher.mock.calls.map(call => call[0])).toEqual([expect.stringContaining("info/refs")]);
    expect(FILES.map(read)).toEqual(FILES.map(() => "first"));
  });

  it("is replaced when main moved on", async () => {
    await run(github({ archives: { [COMMIT]: archive("first") } }));
    expect(await run(github({ commit: OTHER, archives: { [OTHER]: archive("second") } }))).toBe(`Spanwire/api ${OTHER}`);
    expect(FILES.map(read)).toEqual(FILES.map(() => "second"));
    expect(readdirSync(cache).sort()).toEqual(["current", OTHER]);
  });

  it("serves a developer's computer that can't reach GitHub, with a warning naming its commit and age", async () => {
    const now = vi.fn(() => new Date("2026-12-28T12:00:00Z"));
    await run(github({ archives: { [COMMIT]: archive("first") } }), { now });
    now.mockReturnValue(new Date("2026-12-31T12:00:00Z"));
    const warn = vi.fn();
    expect(await run(github({ down: true }), { now, warn })).toBe(`Spanwire/api ${COMMIT} (cached, GitHub unreachable)`);
    expect(FILES.map(read)).toEqual(FILES.map(() => "first"));
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]![0]).toMatch(new RegExp(`WARNING: .*ENOTFOUND.*${COMMIT}, downloaded 3 days ago`));
  });

  it("is never taken when falling back is off, as in CI", async () => {
    await run(github({ archives: { [COMMIT]: archive("first") } }));
    await expect(run(github({ down: true }), { mayFallBack: false })).rejects.toThrow("could not be reached: ENOTFOUND");
    expect(present()).toEqual([]);
  });

  it("is no help without one: unreachable GitHub fails as before", async () => {
    await expect(run(github({ down: true }))).rejects.toThrow(UNREACHABLE);
    expect(present()).toEqual([]);
  });

  it.each([
    ["an HTTP error", () => github({ commit: OTHER, archives: { [OTHER]: new Response("", { status: 500 }) } }), "answered 500"],
    ["a broken archive", () => github({ commit: OTHER, archives: { [OTHER]: Buffer.from("not a tarball") } }), "archive is broken"],
    ["an archive that lacks a file", () => github({ commit: OTHER, archives: { [OTHER]: archive("second", "live.md") } }), "lacks live.md"],
    ["no answer for the archive of a newer main", () => github({ commit: OTHER, archives: { [OTHER]: noAnswer("ECONNRESET") } }), UNREACHABLE],
    ["a certificate from an unknown CA", () => vi.fn().mockRejectedValue(noAnswer("SELF_SIGNED_CERT_IN_CHAIN")), "certificate is not trusted"],
    ["a certificate for another host", () => vi.fn().mockRejectedValue(noAnswer("ERR_TLS_CERT_ALTNAME_INVALID")), "certificate is not trusted"],
    ["a ref listing without main", () => vi.fn(async () => new Response("0000")), "has no branch main"],
  ])("is not taken after %s, which is not being offline", async (_, fetcher, message) => {
    await run(github({ archives: { [COMMIT]: archive("first") } }));
    const warn = vi.fn();
    await expect(run(fetcher() as never, { warn })).rejects.toThrow(message);
    expect(warn).not.toHaveBeenCalled();
    expect(present()).toEqual([]);
    expect(readFileSync(join(cache, "current"), "utf8").trim()).toBe(COMMIT);
  });
});

describe("the system's trusted CAs", () => {
  it.each(["../package.json", "../../native/src-tauri/src/door.rs"])("are used wherever the script is run: %s", file => {
    const runs = readFileSync(join(import.meta.dirname, file), "utf8").match(/^.*[" ]scripts\/hub-api\.mjs.*$/gm);
    expect(runs).toHaveLength(1);
    expect(runs![0]).toContain("--use-system-ca");
  });
});

describe("a damaged or half-written cache", () => {
  it.each([
    ["a changed file", () => writeFileSync(join(cache, COMMIT, "files/openapi.json"), "tampered")],
    ["a missing file", () => rmSync(join(cache, COMMIT, "files/live.md"))],
    ["an added file", () => writeFileSync(join(cache, COMMIT, "files/wire/fixtures/extra.json"), "{}")],
    ["no manifest", () => rmSync(join(cache, COMMIT, "manifest.json"))],
    ["a broken manifest", () => writeFileSync(join(cache, COMMIT, "manifest.json"), "{")],
    ["no pointer to it", () => rmSync(join(cache, "current"))],
  ])("is never used when damaged: %s", async (_, damage) => {
    await run(github({ archives: { [COMMIT]: archive("first") } }));
    damage();
    await expect(run(github({ down: true }))).rejects.toThrow(UNREACHABLE);
    expect(present()).toEqual([]);
    const fetcher = github({ archives: { [COMMIT]: archive("again") } });
    expect(await run(fetcher)).toBe(`Spanwire/api ${COMMIT}`);
    expect(FILES.map(read)).toEqual(FILES.map(() => "again"));
  });

  it("is never half-written: a failed download leaves the last one whole and no staging folder", async () => {
    await run(github({ archives: { [COMMIT]: archive("first") } }));
    await expect(run(github({ commit: OTHER, archives: { [OTHER]: Buffer.from("broken") } }))).rejects.toThrow();
    expect(readdirSync(cache).sort()).toEqual([COMMIT, "current"]);
    expect(await run(github({ down: true }))).toContain(COMMIT);
  });
});

describe("where the cache is and who may fall back", () => {
  it("is the user's cache folder, outside the repository", () => {
    expect(cacheRoot({}, "darwin")).toBe(join(homedir(), "Library/Caches/spanwire/hub-api"));
    expect(cacheRoot({ XDG_CACHE_HOME: "/x" }, "linux")).toBe("/x/spanwire/hub-api");
    expect(cacheRoot({}, "linux")).toBe(join(homedir(), ".cache/spanwire/hub-api"));
    expect(cacheRoot({ LOCALAPPDATA: "C:/L" }, "win32")).toBe(join("C:/L", "spanwire/hub-api"));
  });

  it("is off in CI, which GitHub Actions says in every workflow and the image's build says itself", () => {
    expect(isCI({ CI: "true" })).toBe(true);
    expect(isCI({ CI: "1" })).toBe(true);
    expect(isCI({})).toBe(false);
    expect(isCI({ CI: "" })).toBe(false);
    expect(isCI({ CI: "false" })).toBe(false);
    expect(readFileSync(join(import.meta.dirname, "../Dockerfile"), "utf8")).toMatch(/AS build\n(#.*\n)*ENV CI=true/);
  });

  it("names ages a reader takes in", () => {
    const now = new Date("2026-12-31T12:00:00Z");
    expect(age(new Date("2026-12-31T11:59:00Z"), now)).toBe("1 minute");
    expect(age(new Date("2026-12-31T07:00:00Z"), now)).toBe("5 hours");
    expect(age(new Date("2026-12-21T12:00:00Z"), now)).toBe("10 days");
  });
});
