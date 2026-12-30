// Tasks of the same issue (#95): a card says how many others share its issue, and a task's page lists them with their states.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { copyFor } from "@/components/copy";
import { task } from "./task-fixture";

vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => "/tasks",
    useSearchParams: () => new URLSearchParams(),
  };
});

const { TaskCard } = await import("@/app/tasks/TaskCard");
const { Related } = await import("@/app/tasks/RelatedTasks");

const EN = copyFor("en");
const when = (at: string) => at.slice(11, 16);
const ISSUE = {
  plugin: "github",
  key: "acme/app#7",
  place: "acme/app",
  url: "https://github.com/acme/app/issues/7",
  repository: null,
  number: null,
  title: "One issue, two tasks",
  labelled_by: null,
};

describe("tasks of the same issue (#95)", () => {
  it("tells on the card how many other tasks share its issue", () => {
    const html = renderToStaticMarkup(createElement(TaskCard, { task: task({ issue: ISSUE }), sessions: [], t: EN.tasks, when, siblings: 2 }));
    expect(html).toContain("2 other tasks for this issue, shown on this board");
    expect(renderToStaticMarkup(createElement(TaskCard, { task: task({ issue: ISSUE }), sessions: [], t: EN.tasks, when }))).not.toContain("other task");
  });

  it("lists other tasks of the same issue on the task page, labelled by their own first line, with their states", () => {
    const html = renderToStaticMarkup(
      createElement(Related, {
        siblings: [
          task({ id: "t2", path: "/tasks/t2", state: "claimed", issue: ISSUE, text: "Write the migration\nthen run it" }),
          task({ id: "t3", path: "/tasks/t3", state: "open", issue: ISSUE, text: "Add the backfill script" }),
        ],
        t: EN.tasks,
      }),
    );
    expect(html).toContain("Other tasks for this issue");
    expect(html).toContain('href="/tasks/t2"');
    expect(html).toContain("Write the migration");
    expect(html).toContain("Add the backfill script");
    expect(html).not.toContain(ISSUE.title);
    expect(html).toContain("In progress");
    expect(renderToStaticMarkup(createElement(Related, { siblings: [], t: EN.tasks }))).toBe("");
  });
});
