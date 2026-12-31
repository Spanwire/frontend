// The hub's API files are never kept, only fetched (Spanwire/spanwire#706, scripts/hub-api.mjs): the newest main of Spanwire/api or
// SPANWIRE_API_DIR's folder, and a run that fails leaves none behind that a build could take instead.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error: a plain module without types
import { fetchHubApi } from "@/scripts/hub-api.mjs";

const FILES = ["openapi.json", "openapi.agent.json", "live.schema.json", "live.md", "wire/fixtures/hello.json"];
const COMMIT = "0123456789012345678901234567890123456789";

let root: string;
let to: string;

/** Writes every API file under `folder`, each saying `text`. */
function publish(folder: string, text: string) {
  mkdirSync(join(folder, "wire/fixtures"), { recursive: true });
  for (const file of FILES) {
    writeFileSync(join(folder, file), text);
  }
}

const read = (file: string) => readFileSync(join(to, file), "utf8");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "hub-api-test-"));
  to = join(root, "web");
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
    execFileSync("tar", ["-czf", "api.tar.gz", "-C", "archive", "api-main"], { cwd: root });
    const fetcher = vi.fn(async (url: string) =>
      url.includes("info/refs") ? new Response(`003f${COMMIT} refs/heads/main\n0000`) : new Response(new Uint8Array(readFileSync(join(root, "api.tar.gz")))),
    );
    expect(await fetchHubApi({ to, from: "", fetcher })).toBe(`Spanwire/api ${COMMIT}`);
    expect(fetcher.mock.calls[1]![0]).toBe(`https://codeload.github.com/Spanwire/api/tar.gz/${COMMIT}`);
    expect(FILES.map(read)).toEqual(FILES.map(() => "newest"));
  });

  it("are gone, not old, when the fetch fails", async () => {
    const fetcher = async () => new Response("", { status: 503 });
    await expect(fetchHubApi({ to, from: "", fetcher })).rejects.toThrow("answered 503");
    expect(FILES.filter(file => existsSync(join(to, file)))).toEqual([]);
  });

  it("are all asked for: a folder that lacks one fails", async () => {
    publish(join(root, "api"), "new");
    rmSync(join(root, "api/live.md"));
    await expect(fetchHubApi({ to, from: join(root, "api"), fetcher: vi.fn() })).rejects.toThrow("lacks live.md");
    expect(FILES.filter(file => existsSync(join(to, file)))).toEqual([]);
  });
});
