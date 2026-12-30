// GitHub for this workspace (#94): what it reads and asks of the hub, at a hub with and without the plugin, and what it shows.
import { createElement } from "react";
import type { useEffect } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyFor } from "@/components/copy";
import type { WorkspaceGithubState } from "@/components/github/useWorkspaceGithub";
import { readPlaces } from "@/components/github/places";
import { readWorkspace, saveFeeds, workspaceOfPath } from "@/components/github/workspace-github";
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
    expect(await readWorkspace("w1")).toBe("unreadable");
  });

  it("lists the repositories to choose from, or the hub's refusal", async () => {
    hub(
      [200, { places: [{ place: "acme/app", host: "github.com", path: "acme/app" }], installUrl: "https://example.test/install" }],
      [409, { error: "again" }],
    );
    expect(await readPlaces()).toEqual({ ok: true, places: ["acme/app"], installUrl: "https://example.test/install" });
    expect(await readPlaces()).toEqual({ ok: false, status: 409, error: "again" });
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
  /** The hook as the part holds it. */
  function mount(): WorkspaceGithubState {
    let held: WorkspaceGithubState | undefined;
    renderToStaticMarkup(
      createElement(() => {
        held = useWorkspaceGithub(copyFor("en"), "w1");
        return null;
      }),
    );
    return held!;
  }

  it("says it saved only when the hub took the repositories, and toasts the refusal otherwise", async () => {
    const asked = hub([200, { connections: [] }], [200, { workspace: "w1", places: ["acme/app"] }], [200, { connections: [] }], [403, { error: "no" }]);
    const state = mount();
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    const saved = vi.fn();
    state.save(["acme/app"], saved);
    await vi.waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    state.save([], saved);
    await vi.waitFor(() => expect(SAY).toHaveBeenCalledTimes(2));
    expect(saved).toHaveBeenCalledTimes(1);
    expect(SAY).toHaveBeenLastCalledWith(false, expect.stringContaining("no"));
  });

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

const STATE: WorkspaceGithubState = {
  read: { connected: true, feeds: ["acme/app"] },
  known: true,
  unreadable: false,
  reachable: { ok: true, places: ["acme/app", "acme/web"], installUrl: null },
  busy: false,
  save: () => {},
  retry: () => {},
};
const FALLBACK = "nothing-here";

function show(state: Partial<WorkspaceGithubState>, lang: "en" | "de" = "en") {
  const props = { copy: copyFor(lang), workspace: "w1", state: { ...STATE, ...state }, fallback: FALLBACK };
  return renderToStaticMarkup(createElement(WorkspaceGithubView, props));
}

describe("what it shows", () => {
  it("shows the fallback where there is no plugin", () => {
    expect(show({ read: null })).toBe(FALLBACK);
  });

  it("says that it reads, not that nothing can be connected, until the first read is over", () => {
    const html = show({ known: false, read: null });
    expect(html).toContain("Reading the GitHub connection");
    expect(html).not.toContain(FALLBACK);
    expect(show({ known: false, read: null }, "de")).toContain("wird gelesen");
  });

  it("says that the first read failed, and offers to read again, instead of the fallback", () => {
    const html = show({ read: null, unreadable: true });
    expect(html).toContain("couldn&#x27;t be read");
    expect(html).toContain("Try again");
    expect(html).not.toContain(FALLBACK);
    expect(show({ read: null, unreadable: true }, "de")).toContain("konnte nicht gelesen werden");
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

  it("says issues are added on the Tasks page, with a link there", () => {
    const html = show({});
    expect(html).toContain("added on the Tasks page");
    expect(html).toContain('href="/tasks?workspace=w1"');
    expect(html).not.toContain("Put an issue on the board");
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
