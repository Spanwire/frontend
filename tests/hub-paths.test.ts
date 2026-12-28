// The paths sent on to the hub: the Caddyfile's `@hub` matcher, from which Vite's proxy is made (vite.config.ts).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ConfigEnv, UserConfig } from "vite";
import { describe, expect, it } from "vitest";
import config from "../vite.config";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

const MATCHER = /@hub path (.+)/.exec(read("Caddyfile"))![1]!.trim().split(/\s+/);

const RESOLVED = (config as (env: ConfigEnv) => UserConfig)({ command: "serve", mode: "development" });

/** Whether the proxy of `npm run dev`, or of `vite preview`, sends the address to the hub. */
const proxied = (server: "server" | "preview", address: string) => Object.keys(RESOLVED[server]!.proxy!).some(pattern => new RegExp(pattern).test(address));

describe("the hub's paths", () => {
  it("has /plugins/* in Caddy's matcher", () => {
    expect(MATCHER).toContain("/plugins/*");
  });

  it.each(["server", "preview"] as const)("sends a plugin's public addresses to the hub (%s)", server => {
    expect(proxied(server, "/plugins/github/events")).toBe(true);
    expect(proxied(server, "/plugins/github/return?code=1")).toBe(true);
  });

  it.each(["server", "preview"] as const)("keeps the private door /plugin/v1/ from the hub (%s)", server => {
    expect(proxied(server, "/plugin/v1/")).toBe(false);
    expect(proxied(server, "/plugin/v1/tasks?x=1")).toBe(false);
    // Caddy's matcher: an exact path, or everything below a path ending in a star.
    const caddy = MATCHER.some(p => (p.endsWith("*") ? "/plugin/v1/tasks".startsWith(p.slice(0, -1)) : p === "/plugin/v1/tasks"));
    expect(caddy).toBe(false);
  });

  it("has no page below /plugins/", () => {
    expect(read("app/routes.tsx")).not.toMatch(/["'`]\/plugins(\/|["'`])/);
  });
});
