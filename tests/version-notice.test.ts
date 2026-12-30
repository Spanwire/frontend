// The app's version notice (Spanwire/spanwire#694): version.json at build time, the app's pages against the deployed ones, and the words.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VersionMismatch } from "@/components/VersionNotice";
import { ASK_EVERY, mismatch, watchVersion } from "@/components/version-notice";
import { buildVersion, webVersion } from "@/scripts/web-version";

const OWN = { commit: "a".repeat(40), committedAt: "2026-12-20T10:00:00+01:00" };
const NEWER = { commit: "b".repeat(40), committedAt: "2026-12-20T09:30:00Z" };
const OLDER = { commit: "c".repeat(40), committedAt: "2026-12-19T10:00:00Z" };

describe("the build's version", () => {
  it("is the environment's where given", () => {
    const env = { SPANWIRE_WEB_COMMIT: OWN.commit, SPANWIRE_WEB_COMMITTED_AT: OWN.committedAt };
    expect(buildVersion("/", env)).toEqual(OWN);
  });

  it("is the checkout's last commit otherwise", () => {
    const version = buildVersion(process.cwd(), {});
    expect(version?.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(Date.parse(version!.committedAt)).not.toBeNaN();
  });

  it("is none without either", () => {
    expect(buildVersion("/", {})).toBeNull();
  });
});

describe("the build's plugin", () => {
  /** What the plugin gives the pages and writes beside them. */
  function built(version: typeof OWN | null) {
    const plugin = webVersion(version);
    const emitFile = vi.fn();
    (plugin.generateBundle as unknown as (this: { emitFile: typeof emitFile }) => void).call({ emitFile });
    return { config: (plugin.config as () => unknown)(), emitFile };
  }

  it("writes version.json and gives the pages the same", () => {
    const { config, emitFile } = built(OWN);
    expect(config).toEqual({ define: { SPANWIRE_BUILD_VERSION: JSON.stringify(OWN) } });
    expect(emitFile).toHaveBeenCalledWith({ type: "asset", fileName: "version.json", source: `${JSON.stringify(OWN)}\n` });
  });

  it("writes none without a version", () => {
    expect(built(null).emitFile).not.toHaveBeenCalled();
  });
});

describe("comparing", () => {
  it("says nothing for the same commit", () => {
    expect(mismatch(OWN, OWN)).toBeNull();
  });

  it("says behind or ahead by the time of the commit, across time zones", () => {
    expect(mismatch(OWN, NEWER)?.app).toBe("behind");
    expect(mismatch(OWN, OLDER)?.app).toBe("ahead");
  });
});

describe("watching the deployed version", () => {
  const request = vi.fn();
  const listeners = new Map<string, () => void>();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { spanwireNative: { hub: { request } } });
    vi.stubGlobal("document", {
      visibilityState: "visible",
      addEventListener: (name: string, on: () => void) => listeners.set(name, on),
      removeEventListener: (name: string) => listeners.delete(name),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    request.mockReset();
    listeners.clear();
  });

  it("asks through the app at once, again after a while and when the app comes back", async () => {
    request.mockResolvedValue({ status: 200, body: OWN });
    const tell = vi.fn();
    const stop = watchVersion(OWN, tell);
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledWith("GET", "/version.json", undefined);
    expect(tell).toHaveBeenLastCalledWith(null);

    request.mockResolvedValue({ status: 200, body: NEWER });
    await vi.advanceTimersByTimeAsync(ASK_EVERY);
    expect(tell).toHaveBeenLastCalledWith(expect.objectContaining({ app: "behind" }));

    listeners.get("visibilitychange")!();
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(3);

    stop();
    await vi.advanceTimersByTimeAsync(ASK_EVERY);
    expect(request).toHaveBeenCalledTimes(3);
    expect(listeners.size).toBe(0);
  });

  it("says nothing when version.json is missing, unreadable or out of reach", async () => {
    const answers = [{ status: 404 }, { status: 200, body: "<!doctype html>" }, { status: 401, body: { error: "not signed in" } }];
    for (const answer of answers) {
      request.mockResolvedValueOnce(answer);
    }
    request.mockRejectedValueOnce(new Error("the app calls only /api/v1, not /version.json"));
    const tell = vi.fn();
    const stop = watchVersion(OWN, tell);
    await vi.advanceTimersByTimeAsync(3 * ASK_EVERY);
    stop();
    expect(tell.mock.calls).toEqual([[null], [null], [null], [null]]);
  });

  it("asks nothing in a browser or without a version of its own", async () => {
    watchVersion(null, vi.fn());
    vi.stubGlobal("window", {});
    watchVersion(OWN, vi.fn());
    await vi.advanceTimersByTimeAsync(ASK_EVERY);
    expect(request).not.toHaveBeenCalled();
  });
});

describe("the notice", () => {
  const markup = (app: "behind" | "ahead") => renderToStaticMarkup(createElement(VersionMismatch, { lang: "en", app, close: () => {} }));

  it("says which side is newer", () => {
    expect(markup("behind")).toContain("This app is behind");
    expect(markup("ahead")).toContain("This app is ahead");
  });
});
