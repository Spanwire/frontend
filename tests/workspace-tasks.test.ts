// A workspace's tasks on its own page (#459): the workspace's header offers a Tasks view only where the hub has tasks, and that view is the
// board of the Tasks page fixed to the workspace (no picker), with the send box naming it (#124) and a link to the Tasks page for every
// workspace.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { copyFor } from "@/components/copy";
import { Tabs } from "@/components/ui/tabs";

// The links move through the app's router; rendered on their own, there is none.
vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => "/",
    useSearchParams: () => new URLSearchParams(),
  };
});

const { ViewHeader } = await import("@/components/grid/WorkspaceParts");
const { WorkspaceTasks, boardHref } = await import("@/app/tasks/WorkspaceTasks");

const EN = copyFor("en");
const DE = copyFor("de");

/** The workspace's header inside its views, with or without the Tasks view. */
const header = (tasks?: string) =>
  renderToStaticMarkup(
    createElement(
      Tabs,
      { defaultValue: "graph" },
      createElement(ViewHeader, { id: "w1", name: "Home", rain: null, onRain: () => {}, onDetails: () => {}, tasks, t: EN.grid }),
    ),
  );

describe("the workspace's views", () => {
  it("offer Tasks where the hub has tasks", () => {
    expect(header(EN.tasks.title)).toContain(">Tasks</button>");
  });

  it("leave Tasks out where it has none", () => {
    const html = header();
    expect(html).not.toContain(">Tasks<");
    expect(html).toContain(">Members</button>");
  });
});

describe("a workspace's tasks", () => {
  const view = (lang: "en" | "de") =>
    renderToStaticMarkup(createElement(WorkspaceTasks, { workspace: { id: "w 1", name: "Home" }, t: (lang === "en" ? EN : DE).tasks }));

  it("are the board for that workspace: the send box naming it, without a workspace to pick (WEB #123, #124)", () => {
    const html = view("en");
    expect(html).toContain("Send something to Home…");
    expect(html).toContain(">Send<");
    expect(html).not.toContain('id="tasks-workspace"');
    expect(html).not.toContain("Choose a workspace");
    expect(html).toContain(EN.tasks.connecting);
  });

  it("lead to the Tasks page, where every workspace is, in either language", () => {
    expect(view("en")).toContain(`href="/tasks?workspace=w%201"`);
    expect(view("en")).toContain(EN.tasks.onTasksPage);
    expect(view("de")).toContain("Alle Arbeitsbereiche auf der Aufgaben-Seite");
    expect(boardHref("a/b")).toBe("/tasks?workspace=a%2Fb");
  });
});
