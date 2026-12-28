// The workspace chosen once, in the side bar (WEB #121): the menu's button and the places under it for one workspace and for
// all of them — their addresses, which one is current, and the two lists' names. Fake data, made up.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Workspace } from "@/client/types";
import { copyFor } from "@/components/copy";
import { sideLists } from "@/components/shell/side-lists";

const WORKSPACES = [
  { id: "w1", name: "Ops", orgId: "o1", org: "Acme", restricted: false, role: "admin", agents: 1, unread: 2 },
  { id: "w2", name: "Dev", orgId: "o1", org: "Acme", restricted: false, role: "member", agents: 0, unread: 0 },
] as unknown as Workspace[];

const STATE = vi.hoisted(() => ({ path: "/", query: "" }));

vi.mock("@/client/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => STATE.path,
  useSearchParams: () => new URLSearchParams(STATE.query),
}));

vi.mock("@/components/shell/person-workspaces", () => ({
  useWorkspaces: () => WORKSPACES,
  readWorkspaces: async () => WORKSPACES,
}));

const { Sidebar } = await import("@/components/shell/Sidebar");
const { WorkspaceMenu } = await import("@/components/shell/WorkspaceMenu");

const EN = copyFor("en");

/** The side bar at the given page, with its places. */
const side = (nav: Parameters<typeof Sidebar>[0]["here"]["nav"], tasks = true, insights = true) =>
  renderToStaticMarkup(
    createElement(Sidebar, {
      t: EN,
      here: { nav },
      lists: sideLists([], [], [], EN, null),
      top: null,
      foot: null,
      search: async () => ({}) as never,
      tasks,
      insights,
    }),
  );

beforeEach(() => {
  STATE.path = "/";
  STATE.query = "";
});

describe("the side bar for one workspace", () => {
  it("names the workspace, lists its places with its address, and marks the current one", () => {
    STATE.query = "workspace=w1";
    const html = side("insights");
    expect(html).toContain('aria-label="Workspace: Ops"');
    expect(html).toContain('aria-label="Ops"');
    expect(html).toContain('aria-label="Yours"');
    expect(html).toContain('href="/?workspace=w1"');
    expect(html).toMatch(/href="\/insights\?workspace=w1" aria-current="page"/);
    expect(html).toContain('href="/tasks?workspace=w1"');
    expect(html).toContain('href="/workspaces/w1/settings"');
    expect(html.indexOf('href="/?workspace=w1"')).toBeLessThan(html.indexOf('href="/insights?workspace=w1"'));
    expect(html.indexOf('href="/tasks?workspace=w1"')).toBeLessThan(html.indexOf('href="/workspaces/w1/settings"'));
  });

  it("leaves out Insights and Tasks where the hub has them not, and marks Overview for the workspaces page", () => {
    STATE.query = "workspace=w1";
    const html = side("workspaces", false, false);
    expect(html).not.toContain('href="/insights');
    expect(html).not.toContain('href="/tasks');
    expect(html).toContain('href="/?workspace=w1" aria-current="page"');
  });
});

describe("the side bar for all workspaces", () => {
  it("names all workspaces, lists the places without an address, and has no Settings", () => {
    STATE.path = "/insights";
    const html = side("insights");
    expect(html).toContain('aria-label="Workspace: All workspaces"');
    expect(html).toContain('aria-label="All workspaces"');
    expect(html).toContain('href="/workspaces"');
    expect(html).toMatch(/href="\/insights" aria-current="page"/);
    expect(html).toContain('href="/tasks"');
    expect(html).not.toContain("/settings");
  });

  it("puts Agents before Stations in the person's own list", () => {
    const html = side("agents");
    expect(html.indexOf('href="/agents"')).toBeLessThan(html.indexOf('href="/sessions"'));
    expect(html).toMatch(/href="\/agents" aria-current="page"/);
  });
});

describe("the workspace menu button", () => {
  it("is the way to make a workspace when there is none yet", () => {
    const html = renderToStaticMarkup(createElement(WorkspaceMenu, { t: EN, workspaces: [], chosen: null }));
    expect(html).toContain('href="/workspaces?new=workspace"');
    expect(html).toContain("New workspace");
    expect(html).not.toContain("Workspace:");
  });
});
