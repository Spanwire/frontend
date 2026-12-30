// Tasks of the same issue (#95): a card says how many others share its issue, and a task's page lists them with their states. The list is
// read again with every change of the task (#170), one read at a time, and says when only the newest tasks were searched for it.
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
const { oneAtATime } = await import("@/app/tasks/task");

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
        more: false,
        t: EN.tasks,
      }),
    );
    expect(html).toContain("Other tasks for this issue");
    expect(html).toContain('href="/tasks/t2"');
    expect(html).toContain("Write the migration");
    expect(html).toContain("Add the backfill script");
    expect(html).not.toContain(ISSUE.title);
    expect(html).toContain("In progress");
    expect(renderToStaticMarkup(createElement(Related, { siblings: [], more: false, t: EN.tasks }))).toBe("");
  });

  it("says when only the newest tasks were searched for them, also when none was found (#170)", () => {
    const listed = renderToStaticMarkup(
      createElement(Related, {
        siblings: [task({ id: "t2", path: "/tasks/t2", state: "claimed", issue: ISSUE, text: "Write the migration\nthen run it" })],
        more: true,
        t: EN.tasks,
      }),
    );
    expect(listed).toContain("Write the migration");
    expect(listed).toContain("Only the newest 1000 tasks were searched.");
    const alone = renderToStaticMarkup(createElement(Related, { siblings: [], more: true, t: EN.tasks }));
    expect(alone).toContain("Other tasks for this issue");
    expect(alone).toContain("Only the newest 1000 tasks were searched.");
    expect(alone).not.toContain("<li");
    const de = renderToStaticMarkup(createElement(Related, { siblings: [], more: true, t: copyFor("de").tasks }));
    expect(de).toContain("Nur die neuesten 1000 Aufgaben wurden durchsucht.");
  });
});

describe("reading the other tasks one at a time (#170)", () => {
  /** A test read: it answers after a few ms, and keeps how many reads ran at once and what `done` was told. */
  const counting = () => {
    const state = { atOnce: 0, worst: 0, answered: [] as [string, string][] };
    const ask = async (input: string) => {
      state.atOnce += 1;
      state.worst = Math.max(state.worst, state.atOnce);
      await new Promise(resolve => setTimeout(resolve, 5));
      state.atOnce -= 1;
      return `read of ${input}`;
    };
    return { state, ask, done: (input: string, output: string) => state.answered.push([input, output]) };
  };

  it("never runs two reads at once, and reads once more after a change during a read, with the latest task", async () => {
    const { state, ask, done } = counting();
    const read = oneAtATime(ask, done);
    read("first");
    read("second");
    read("third");
    await vi.waitFor(() => expect(state.answered).toHaveLength(2));
    expect(state.worst).toBe(1);
    expect(state.answered).toEqual([
      ["first", "read of first"],
      ["third", "read of third"],
    ]);
  });

  it("keeps reading after a read that answered in error", async () => {
    let stumbled = true;
    const answered: [string, string][] = [];
    const ask = async (input: string) => {
      if (stumbled) {
        stumbled = false;
        throw new Error("the hub stumbled");
      }
      return `read of ${input}`;
    };
    const read = oneAtATime(ask, (input, output) => answered.push([input, output]));
    read("first");
    read("second");
    await vi.waitFor(() => expect(answered).toEqual([["second", "read of second"]]));
  });
});
