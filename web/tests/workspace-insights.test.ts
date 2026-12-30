// A workspace leads to its Insights (#103): the log's header links to the Insights page where the hub has Insights, the workspace's
// header has no view tabs, and the Workspaces inspector leads there too.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DisplaySettings } from "next-app-kit-ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Workspace } from "@/client/types";
import { askPage } from "@/app/insights/insights";
import { copyFor } from "@/components/copy";
import { FORMAT } from "@/components/dates";
import { LogPanel, ViewHeader } from "@/components/grid/WorkspaceParts";
import { hub } from "./fake-hub";

// The links move through the app's router; rendered on their own, there is none.
vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => "/",
    useSearchParams: () => new URLSearchParams(),
  };
});

const { WorkspaceInspector } = await import("@/app/workspaces/WorkspaceInspector");

const EN = copyFor("en");
const noop = () => {};
/** The rendered link to the workspace's Insights page, as it appears in the markup. */
const WORKSPACE_HREF = 'href="/insights?workspace=w1"';
/** The inspector's forms, answering nothing. */
const FORMS = { invite: async () => null, remove: async () => null };

/** Rendered as a page renders it, with the display settings around it. */
const html = (el: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(
    createElement(DisplaySettings, { lang: "en", display: { timeZone: "UTC", theme: "light" }, format: FORMAT } as Parameters<typeof DisplaySettings>[0], el),
  );

/** The workspace the inspector shows, overridden as a test needs. */
const workspace = (over: Partial<Workspace> = {}): Workspace => ({
  id: "w1",
  name: "Home",
  orgId: "o1",
  org: "Acme",
  restricted: false,
  role: "member",
  agents: 1,
  unread: 0,
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("askPage with a number of rows", () => {
  it("asks the hub for this workspace with limit=5", async () => {
    const asked = hub([200, { items: [], next: null }]);
    await expect(askPage({ workspace: "w1" }, undefined, 5)).resolves.toEqual({ status: "ready", items: [], next: null });
    expect(asked.map(a => a[1])).toEqual(["/api/v1/search?workspace=w1&limit=5"]);
  });

  it("still asks for limit=50 without the number", async () => {
    const asked = hub([200, { items: [], next: null }]);
    await expect(askPage({ workspace: "w1" })).resolves.toEqual({ status: "ready", items: [], next: null });
    expect(asked.map(a => a[1])).toEqual(["/api/v1/search?workspace=w1&limit=50"]);
  });
});

describe("the log's header", () => {
  /** The log with its header, with or without the Insights way in. */
  const log = (hasInsights?: boolean) =>
    html(
      createElement(LogPanel, {
        rows: [],
        fresh: new Set<string>(),
        reduce: true,
        lastDay: 0,
        live: "live",
        paused: false,
        onPause: noop,
        workspaceId: "w1",
        insights: EN.insights,
        hasInsights,
        t: EN.grid,
      }),
    );

  it("links to the workspace's Insights page where the hub has Insights", () => {
    const html = log(true);
    expect(html).toContain(WORKSPACE_HREF);
    expect(html).toContain(EN.insights.openInInsights);
  });

  it("leaves the Insights link out where the hub has none", () => {
    expect(log(false)).not.toContain(EN.insights.openInInsights);
    expect(log()).not.toContain(EN.insights.openInInsights);
  });
});

describe("the workspace's header", () => {
  it("has no view tabs, only the name and its buttons", () => {
    const markup = html(createElement(ViewHeader, { id: "w1", name: "Home", rain: null, onRain: noop, onDetails: noop, t: EN.grid }));
    expect(markup).not.toContain('role="tab"');
    expect(markup).not.toContain('role="tablist"');
    expect(markup).toContain("Home");
  });
});

describe("the Workspaces inspector", () => {
  /** The inspector for one workspace, with or without the Insights way in. */
  const inspector = (hasInsights?: boolean) =>
    renderToStaticMarkup(createElement(WorkspaceInspector, { w: workspace(), t: EN, shared: false, agents: [], members: [], forms: FORMS, hasInsights }));

  it("shows the second button only when told the hub has Insights, and where it leads", () => {
    const withInsights = inspector(true);
    expect(withInsights).toContain(EN.insights.openInInsights);
    expect(withInsights).toContain('href="/insights?workspace=w1"');
    expect(withInsights).toContain('href="/?workspace=w1"');
    expect(inspector(false)).not.toContain(EN.insights.openInInsights);
    expect(inspector()).not.toContain(EN.insights.openInInsights);
  });
});
