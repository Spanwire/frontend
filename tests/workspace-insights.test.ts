// A workspace leads to its Insights (#103): the hook asks for five rows, the tab shows them with links to the Insights page in each
// state, the row links where it is told to, the tab appears only where the hub has Insights, and the Workspaces inspector leads there too.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DisplaySettings } from "next-app-kit-ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Insight, Workspace } from "@/client/types";
import { askPage } from "@/app/insights/insights";
import { copyFor } from "@/components/copy";
import { Tabs } from "@/components/ui/tabs";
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

const { InsightRow } = await import("@/app/insights/InsightsView");
const { WorkspaceInsights, WorkspaceInsightsBody } = await import("@/app/insights/WorkspaceInsights");
const { ViewHeader } = await import("@/components/grid/WorkspaceParts");
const { WorkspaceInspector } = await import("@/app/workspaces/WorkspaceInspector");

const EN = copyFor("en");
const DE = copyFor("de");
const WHEN = (at: string) => at.slice(0, 10);
const noop = () => {};
/** The rendered link to the workspace's Insights page, as it appears in the markup. */
const WORKSPACE_HREF = 'href="/insights?workspace=w1"';
/** The inspector's forms, answering nothing. */
const FORMS = { invite: async () => null, remove: async () => null };

/** An insight with the fields the rows read, overridden as a test needs. */
const insight = (over: Partial<Insight> = {}): Insight => ({
  kind: "message",
  id: "i1",
  time: "2026-12-26T22:30:00Z",
  workspace: { id: "w1", name: "Home" },
  agent: { id: "lead", name: "lead", person: "ana" },
  to: [],
  what: "Hello",
  what_cut: false,
  why: null,
  against: null,
  state: null,
  result: null,
  result_cut: false,
  ended: null,
  path: null,
  ...over,
});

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

describe("a workspace's Insights tab", () => {
  /** The tab's drawn state, as the hook hands it over. */
  const body = (status: "loading" | "ready" | "unreachable" | "noWorkspace", items: Insight[] = []) =>
    renderToStaticMarkup(
      createElement(WorkspaceInsightsBody, { workspace: "w1", t: EN.insights, states: EN.tasks.states, when: WHEN, status, items, retry: noop }),
    );

  it("shows the loading text while asked", () => {
    expect(body("loading")).toContain(EN.insights.loading);
  });

  it("shows the rows with links that have the workspace and the id, and the link below them", () => {
    const html = body("ready", [insight(), insight({ id: "i2", what: "Second", time: "2026-12-25T10:00:00Z" })]);
    expect(html).toContain('href="/insights?workspace=w1&amp;id=i1"');
    expect(html).toContain('href="/insights?workspace=w1&amp;id=i2"');
    expect(html).toContain(">Hello<");
    expect(html).toContain(">Second<");
    expect(html).toContain("2026-12-26");
    expect(html).toContain(EN.insights.kinds.message);
    expect(html).toContain("lead");
    expect(html).toContain(WORKSPACE_HREF);
    expect(html).toContain(EN.insights.openInInsights);
  });

  it("says nothing has happened yet, with the link kept, in English and German", () => {
    const html = body("ready");
    expect(html).toContain(EN.insights.emptyWorkspace);
    expect(html).toContain(WORKSPACE_HREF);
    expect(html).toContain(EN.insights.openInInsights);
    expect(
      renderToStaticMarkup(
        createElement(WorkspaceInsightsBody, { workspace: "w1", t: DE.insights, states: DE.tasks.states, when: WHEN, status: "ready", items: [], retry: noop }),
      ),
    ).toContain(DE.insights.emptyWorkspace);
  });

  it("says the hub can't be reached, with the retry button", () => {
    const html = body("unreachable");
    expect(html).toContain(EN.insights.unreachable.replaceAll("'", "&#x27;"));
    expect(html).toContain(EN.insights.retry);
  });

  it("says the workspace isn't there", () => {
    expect(body("noWorkspace")).toContain(EN.insights.noWorkspace.replaceAll("'", "&#x27;"));
  });

  it("shows the loading text before the hook's first answer", () => {
    const html = renderToStaticMarkup(
      createElement(
        DisplaySettings,
        { lang: "en", display: { timeZone: "UTC", theme: "light" } } as never,
        createElement(WorkspaceInsights, { workspace: "w1", t: EN.insights, states: EN.tasks.states }),
      ),
    );
    expect(html).toContain(EN.insights.loading);
  });
});

describe("an Insights row with an href", () => {
  /** One row, with or without the href it links to. */
  const row = (item: Insight, href?: string) =>
    renderToStaticMarkup(createElement(InsightRow, { item, t: EN.insights, states: EN.tasks.states, when: WHEN, href }));

  it("links its text where the href says", () => {
    const html = row(insight(), "/insights?workspace=w1&id=i1");
    expect(html).toContain('href="/insights?workspace=w1&amp;id=i1"');
    expect(html).toContain(">Hello<");
  });

  it("changes nothing without an href: a message stays plain and a task keeps its path", () => {
    expect(row(insight())).not.toContain('href="/insights');
    const task = row(insight({ kind: "task", state: "claimed", path: "/tasks/t1", what: "Fix the link" }));
    expect(task).toContain('href="/tasks/t1"');
    expect(task).not.toContain('href="/insights');
  });
});

describe("the workspace's header", () => {
  /** The workspace's header inside its views, with the tasks view, with or without the Insights view. */
  const header = (insights?: string) =>
    renderToStaticMarkup(
      createElement(
        Tabs,
        { defaultValue: "graph" },
        createElement(ViewHeader, { id: "w1", name: "Home", rain: null, onRain: noop, onDetails: noop, tasks: EN.tasks.title, insights, t: EN.grid }),
      ),
    );

  it("offers Insights after Tasks where it is given", () => {
    const html = header(EN.insights.title);
    expect(html).toContain(">Insights</button>");
    expect(html.indexOf(">Insights</button>")).toBeGreaterThan(html.indexOf(">Tasks</button>"));
  });

  it("leaves Insights out where it is not given", () => {
    const html = header();
    expect(html).not.toContain(">Insights<");
    expect(html).toContain(">Tasks</button>");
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
