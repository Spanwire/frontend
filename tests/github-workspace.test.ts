// GitHub for this workspace (#94): what it reads and asks of the hub, at a hub with and without the plugin, and what it shows.
import { createElement } from "react";
import type { useEffect } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyFor } from "@/components/copy";
import type { GithubIssuesState } from "@/components/github/useGithubIssues";
import type { WorkspaceGithubState } from "@/components/github/useWorkspaceGithub";
import { readReachable, readWorkspace, saveFeeds, workspaceOfPath } from "@/components/github/workspace-github";
import { hub } from "./fake-hub";

const SAY = vi.fn();

vi.mock("react", async original => ({ ...(await original<{ useEffect: typeof useEffect }>()), useEffect: (effect: () => unknown) => void effect() }));
vi.mock("@/components/shell/Toasts", () => ({ useToast: () => SAY }));

const { WorkspaceGithubView } = await import("@/components/github/WorkspaceGithub");
const { useWorkspaceGithub } = await import("@/components/github/useWorkspaceGithub");

beforeEach(() => vi.stubGlobal("window", new EventTarget()));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const CONNECTION = { plugin: "github", connected: true, workspaces: ["w1"], places: ["acme/app"], feeds: [{ workspace: "w1", places: ["acme/app"] }] };
const PLACES = "/api/v1/workspaces/w1/plugins/github/places";

describe("the workspace in the address", () => {
  it("is the one of the Settings page, and none for another address", () => {
    expect(workspaceOfPath("/workspaces/w1/settings")).toBe("w1");
    expect(workspaceOfPath("/workspaces/w%201/settings/")).toBe("w 1");
    expect(workspaceOfPath("/workspaces")).toBe("");
    expect(workspaceOfPath("/account")).toBe("");
  });
});

describe("what it reads", () => {
  it("is nothing without the plugin, at a hub from before plugins or one that doesn't list it", async () => {
    hub([404, { error: "not found" }], [200, { connections: [] }]);
    expect(await readWorkspace("w1")).toBeNull();
    expect(await readWorkspace("w1")).toBeNull();
  });

  it("is not connected for a person who isn't, without asking for repositories", async () => {
    const asked = hub([200, { connections: [{ ...CONNECTION, connected: false }] }]);
    expect(await readWorkspace("w1")).toEqual({ connected: false, feeds: [] });
    expect(asked).toHaveLength(1);
  });

  it("is the repositories that feed the workspace", async () => {
    const asked = hub([200, { connections: [CONNECTION] }], [200, { workspace: "w1", places: ["acme/web"] }]);
    expect(await readWorkspace("w1")).toEqual({ connected: true, feeds: ["acme/web"] });
    expect(asked[1].slice(0, 2)).toEqual(["GET", PLACES]);
  });

  it("falls back on the connection's feeds when the workspace's list can't be read, and keeps what it knew when nothing answers", async () => {
    hub([200, { connections: [CONNECTION] }], [500, { error: "x" }]);
    expect(await readWorkspace("w1")).toEqual({ connected: true, feeds: ["acme/app"] });
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
    const last = { connected: true, feeds: ["acme/web"] };
    expect(await readWorkspace("w1", last)).toBe(last);
    expect(await readWorkspace("w1")).toBeNull();
  });

  it("lists the repositories to choose from, or the hub's refusal", async () => {
    hub(
      [200, { places: [{ place: "acme/app", host: "github.com", path: "acme/app" }], installUrl: "https://example.test/install" }],
      [409, { error: "again" }],
    );
    expect(await readReachable()).toEqual({ ok: true, places: ["acme/app"], installUrl: "https://example.test/install" });
    expect(await readReachable()).toEqual({ ok: false, status: 409, error: "again" });
  });
});

describe("saving", () => {
  it("replaces the workspace's list", async () => {
    const asked = hub([200, { workspace: "w1", places: ["acme/app"] }], [403, { error: "no" }]);
    expect(await saveFeeds("w1", ["acme/app"])).toEqual({ ok: true, places: ["acme/app"] });
    expect(asked).toEqual([["PUT", PLACES, { places: ["acme/app"] }]]);
    expect(await saveFeeds("w1", [])).toEqual({ ok: false, status: 403, error: "no" });
  });
});

describe("the hook", () => {
  it("reads the connection, then the repositories of a connected person", async () => {
    const asked = hub([200, { connections: [CONNECTION] }], [200, { workspace: "w1", places: [] }], [200, { places: [], installUrl: null }]);
    renderToStaticMarkup(
      createElement(() => {
        useWorkspaceGithub(copyFor("en"), "w1");
        return null;
      }),
    );
    await vi.waitFor(() => expect(asked).toHaveLength(3));
    expect(asked.map(a => a[1])).toContain("/api/v1/plugins/github/places");
  });
});

const ISSUES: GithubIssuesState = { offered: false, listing: null, picked: {}, busy: false, show: () => {}, pick: () => {} };
const STATE: WorkspaceGithubState = {
  read: { connected: true, feeds: ["acme/app"] },
  known: true,
  reachable: { ok: true, places: ["acme/app", "acme/web"], installUrl: null },
  busy: false,
  save: () => {},
  retry: () => {},
};
const FALLBACK = "nothing-here";

function show(state: Partial<WorkspaceGithubState>, lang: "en" | "de" = "en") {
  const props = { copy: copyFor(lang), state: { ...STATE, ...state }, issues: ISSUES, fallback: FALLBACK };
  return renderToStaticMarkup(createElement(WorkspaceGithubView, props));
}

describe("what it shows", () => {
  it("shows the fallback until it knows, and where there is no plugin", () => {
    expect(show({ known: false })).toBe(FALLBACK);
    expect(show({ read: null })).toBe(FALLBACK);
  });

  it("says that GitHub isn't connected, and links the Account page", () => {
    const html = show({ read: { connected: false, feeds: [] } });
    expect(html).toContain("not connected GitHub yet");
    expect(html).toContain('href="/account"');
    expect(html).not.toContain("Save repositories");
  });

  it("offers the repositories with the workspace's own ticked, and saving", () => {
    const html = show({});
    expect(html).toContain("GitHub for this workspace");
    expect(html).toContain("acme/app");
    expect(html).toContain("acme/web");
    expect(html).toContain("Save repositories");
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
  });

  it("is in German", () => {
    expect(show({}, "de")).toContain("GitHub für diesen Arbeitsbereich");
  });

  it("says that it reads, and why it can't, with the ways on", () => {
    expect(show({ reachable: null })).toContain("Reading your repositories");
    const html = show({ reachable: { ok: false, status: 409, error: "sign in again" } });
    expect(html).toContain("sign in again");
    expect(html).toContain("Try again");
    expect(html).toContain('href="/account"');
  });

  it("says that the App reaches nothing yet", () => {
    expect(show({ reachable: { ok: true, places: [], installUrl: null } })).toContain("reaches none of your repositories");
  });
});
