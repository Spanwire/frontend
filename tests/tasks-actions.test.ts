// The task pages' calls (#453): adding a task with only what was chosen, cancelling, handing back with the claim the page saw, a task's
// page and what happened to it, a station's setting for tasks, and whether the hub has tasks at all (a hub without them answers 404).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TaskWhole } from "@/client/types";
import { Actions, runAgentAsk } from "@/app/tasks/TaskView";
import {
  cancelTask,
  eventText,
  handBack,
  historyOf,
  postTask,
  readTask,
  runWithAgent,
  saveTaskSetting,
  siblingsOfTask,
  SIBLING_PAGES,
} from "@/app/tasks/actions";
import { ASK_AGAIN_MS, askUntilKnown, forgetTasks, hasTasks } from "@/components/shell/has-tasks";
import { readWorkspaces } from "@/components/shell/person-workspaces";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";
import { EIGHT, task } from "./task-fixture";

const EN = copyFor("en").tasks;
const DE = copyFor("de").tasks;
const CLAUDE = "claude-code";

beforeEach(() => forgetTasks());
afterEach(() => vi.unstubAllGlobals());

describe("the task pages' calls", () => {
  it("add a task with its text, and the station and agent only when chosen", async () => {
    const asked = hub([200, { id: "t1" }], [200, { id: "t2" }]);
    await postTask({ text: "Fix the link", workspace: "w1", station: "", agent: "" });
    await postTask({ text: "Fix it", workspace: "w1", station: "st1", agent: "qwen-code" });
    expect(asked).toEqual([
      ["POST", "/api/v1/tasks", { text: "Fix the link", workspace: "w1" }],
      ["POST", "/api/v1/tasks", { text: "Fix it", workspace: "w1", station: "st1", coding_agent: "qwen-code" }],
    ]);
  });

  it("cancel a task, and hand it back with the claim the page showed", async () => {
    const asked = hub();
    await cancelTask("t1");
    await handBack("t1", 3);
    expect(asked).toEqual([
      ["POST", "/api/v1/tasks/t1/cancel", undefined],
      ["POST", "/api/v1/tasks/t1/release", { claim: 3 }],
    ]);
  });

  it("say a refusal in the page's language", async () => {
    hub([409, { error: "the task is done", code: "conflict" }]);
    expect(await handBack("t1", 1)).toEqual({ ok: false, error: expect.stringContaining("the task is done") });
  });

  it("gives a task to Claude Code, with the claim only for a claimed task", async () => {
    const asked = hub([200, { id: "t657" }], [200, { id: "t657" }]);
    await runWithAgent("t657", CLAUDE, undefined);
    await runWithAgent("t657", CLAUDE, 3);
    expect(asked).toEqual([
      ["POST", "/api/v1/tasks/t657/agent", { coding_agent: CLAUDE }],
      ["POST", "/api/v1/tasks/t657/agent", { coding_agent: CLAUDE, claim: 3 }],
    ]);
  });

  it("says a refusal of giving a task to Claude Code in the page's language, e.g. while its session still runs", async () => {
    hub([409, { error: "the session still runs", code: "conflict" }]);
    expect(await runWithAgent("t657", CLAUDE, undefined)).toEqual({ ok: false, error: expect.stringContaining("the session still runs") });
  });
});

describe("reading a task", () => {
  it("reads it whole, and nothing for one that doesn't exist", async () => {
    hub([200, { id: "t657", text: "whole" }], [404, { error: "no such task", code: "not_found" }]);
    expect(await readTask("t657")).toEqual({ id: "t657", text: "whole" });
    expect(await readTask("t2")).toBeNull();
  });

  it("read what happened to a task from its workspace's activity, oldest first", async () => {
    const asked = hub([
      200,
      {
        events: [
          { id: 3, type: "task.done", category: "tasks", data: { task: "t657", holder: "mac-1" }, created_at: "c" },
          { id: 2, type: "task.claimed", category: "tasks", data: { task: "t2", holder: "x" }, created_at: "b" },
          { id: 1, type: "task.posted", category: "tasks", data: { task: "t657", by: "marcel" }, created_at: "a" },
        ],
      },
    ]);
    expect((await historyOf("w 1", "t657")).map(e => e.id)).toEqual([1, 3]);
    expect(asked[0]![1]).toBe("/api/v1/workspaces/w%201/events?category=tasks&limit=200");
  });
});

describe("siblings of a task's issue (#95)", () => {
  const issue = {
    plugin: "github",
    key: "acme/app#7",
    place: "acme/app",
    url: "https://github.com/acme/app/issues/7",
    repository: null,
    number: null,
    title: "One issue, two tasks",
    labelled_by: null,
  };
  /** A task of another issue, for the pages that hold no sibling of `mine`. */
  const other = { ...issue, key: "acme/app#8" };
  /** A full page of 200 tasks, the first one a sibling of `mine`, the last one named by its id for the next page's cursor. */
  const fullPage = (siblingId: string, lastId: string) => ({
    tasks: Array.from({ length: 200 }, (_, i) => {
      let id = `${lastId}-${i}`;
      if (i === 0) {
        id = siblingId;
      } else if (i === 199) {
        id = lastId;
      }
      return { id, issue: i === 0 ? issue : other, created_at: EIGHT };
    }),
  });
  /** A full page of 200 tasks, none of them a sibling of `mine`, the last one named by its id for the next page's cursor. */
  const otherPage = (lastId: string) => ({
    tasks: Array.from({ length: 200 }, (_, i) => ({ id: i === 199 ? lastId : `${lastId}-${i}`, issue: other, created_at: EIGHT })),
  });
  const mine = () => task({ id: "me", issue: issue as never }) as unknown as TaskWhole;
  /** SIBLING_PAGES full pages of listTasks, each built by `page` from the page's number. */
  const fullPages = (page: (i: number) => unknown) => hub(...Array.from({ length: SIBLING_PAGES }, (_, i) => [200, page(i)] as [number, unknown]));

  it("pages with the last task's id as cursor until a short page, keeping only siblings", async () => {
    const asked = hub(
      [200, fullPage("sib-1", "last-1")],
      [
        200,
        {
          tasks: [
            { id: "sib-2", issue, created_at: EIGHT },
            { id: "other", issue: other, created_at: EIGHT },
          ],
        },
      ],
    );
    const r = await siblingsOfTask(mine());
    expect(r.tasks.map(t => t.id)).toEqual(["sib-1", "sib-2"]);
    expect(r.more).toBe(false);
    expect(asked).toEqual([
      ["GET", "/api/v1/tasks?workspace=w1&limit=200", undefined],
      ["GET", "/api/v1/tasks?workspace=w1&limit=200&before=last-1", undefined],
    ]);
  });

  it("stops after SIBLING_PAGES full pages, without asking for another, and says older tasks went unsearched (#170)", async () => {
    const asked = fullPages(i => fullPage(`sib-${i}`, `last-${i}`));
    const r = await siblingsOfTask(mine());
    expect(r.tasks.map(t => t.id)).toEqual(Array.from({ length: SIBLING_PAGES }, (_, i) => `sib-${i}`));
    expect(r.more).toBe(true);
    expect(asked).toHaveLength(SIBLING_PAGES);
  });

  it("says it searched only the newest tasks even when none of them shares the issue (#170)", async () => {
    const asked = fullPages(i => otherPage(`last-${i}`));
    expect(await siblingsOfTask(mine())).toEqual({ tasks: [], more: true });
    expect(asked).toHaveLength(SIBLING_PAGES);
  });

  it("says the tasks it found are all of them when a page answers in error (#170)", async () => {
    hub([200, fullPage("sib-1", "last-1")], [500, { error: "the hub stumbled" }]);
    const r = await siblingsOfTask(mine());
    expect(r.tasks.map(t => t.id)).toEqual(["sib-1"]);
    expect(r.more).toBe(false);
  });

  it("asks nothing for a task without an issue", async () => {
    const asked = hub();
    expect(await siblingsOfTask(task() as unknown as TaskWhole)).toEqual({ tasks: [], more: false });
    expect(asked).toEqual([]);
  });
});

describe("a task's activity and a station's setting", () => {
  it("word each kind of task activity, with who did it", () => {
    expect(eventText({ type: "task.posted", data: { by: "marcel" } }, EN)).toBe("marcel posted it");
    expect(eventText({ type: "task.lost", data: { holder: "mac-1", why: "station offline" } }, EN)).toBe("mac-1 lost it: station offline");
    expect(eventText({ type: "task.done", data: { holder: "mac-1" } }, DE)).toBe("mac-1 hat sie erledigt");
    expect(eventText({ type: "task.cancelled", data: {} }, EN)).toBe("Someone cancelled it");
    expect(eventText({ type: "task.renamed", data: {} }, EN)).toBe("task.renamed");
  });

  it("save a station's setting for tasks", async () => {
    const asked = hub(
      [200, { name: "Mac", tasks: "last", tasksAtOnce: 2, wakeForTasks: false }],
      [200, { name: "Mac", tasks: "on", tasksAtOnce: null, wakeForTasks: true }],
    );
    expect(await saveTaskSetting("st 1", "last", 2, false)).toEqual({
      ok: true,
      value: { name: "Mac", tasks: "last", tasksAtOnce: 2, wakeForTasks: false },
    });
    expect(await saveTaskSetting("st 2", "on", null, true)).toEqual({
      ok: true,
      value: { name: "Mac", tasks: "on", tasksAtOnce: null, wakeForTasks: true },
    });
    expect(asked).toEqual([
      ["PATCH", "/api/v1/stations/st%201/install", { tasks: "last", tasksAtOnce: 2, wakeForTasks: false }],
      ["PATCH", "/api/v1/stations/st%202/install", { tasks: "on", tasksAtOnce: null, wakeForTasks: true }],
    ]);
  });
});

describe("whether the hub has tasks", () => {
  it("is asked once, and a hub without them answers 404", async () => {
    const asked = hub([404, { error: "not found" }]);
    expect(await hasTasks()).toBe(false);
    expect(await hasTasks()).toBe(false);
    expect(asked).toEqual([["GET", "/api/v1/tasks?limit=1", undefined]]);
  });

  it("is unknown after any other failure, asked again, and yes once the hub lists them", async () => {
    const asked = hub([500, {}], [503, {}], [200, { tasks: [], counts: {}, more: false }]);
    expect(await hasTasks()).toBeNull();
    expect(await hasTasks()).toBeNull();
    expect(await hasTasks()).toBe(true);
    expect(await hasTasks()).toBe(true);
    expect(asked).toHaveLength(3);
  });
});

describe("asking again after an answer that said nothing", () => {
  afterEach(() => vi.useRealTimers());

  it("asks for the workspaces again every ASK_AGAIN_MS until the hub answers, then stops", async () => {
    vi.useFakeTimers();
    const asked = hub([500, {}], [200, { workspaces: [{ id: "w1", name: "Home" }] }]);
    const got: unknown[] = [];
    const stop = askUntilKnown(readWorkspaces, x => got.push(x));
    await vi.advanceTimersByTimeAsync(0);
    expect(got).toEqual([null]);
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS);
    expect(got).toEqual([null, [{ id: "w1", name: "Home" }]]);
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS * 3);
    expect(asked).toHaveLength(2);
    stop();
  });

  it("stops asking once stopped", async () => {
    vi.useFakeTimers();
    const asked = hub([500, {}], [500, {}]);
    const stop = askUntilKnown(readWorkspaces, () => {});
    await vi.advanceTimersByTimeAsync(0);
    stop();
    await vi.advanceTimersByTimeAsync(ASK_AGAIN_MS * 3);
    expect(asked).toHaveLength(1);
  });
});

describe("Run with Claude Code instead (Spanwire #657)", () => {
  const run = async () => ({ ok: true as const, value: undefined });
  /** The task's actions for a task in this state and needing this agent (null: any). */
  const actions = (state: "open" | "claimed" | "done", agent: string | null, lang: "en" | "de" = "en") =>
    renderToStaticMarkup(
      createElement(Actions, {
        task: task({ state, needs: { coding_agent: agent, model: null, os: null, station: null } }) as unknown as TaskWhole,
        stalled: false,
        cancel: run,
        handBack: run,
        runAgent: run,
        t: copyFor(lang).tasks,
      }),
    );

  it("shows beside Cancel for an open or claimed task that doesn't need Claude Code", () => {
    for (const state of ["open", "claimed"] as const) {
      for (const agent of [null, "opencode"]) {
        const html = actions(state, agent);
        expect(html).toContain(EN.runAgent);
        expect(html).toContain(EN.cancel);
      }
    }
  });

  it("does not show for a task that needs Claude Code, nor for a task that has ended", () => {
    expect(actions("open", CLAUDE)).not.toContain(EN.runAgent);
    expect(actions("claimed", CLAUDE)).not.toContain(EN.runAgent);
    expect(actions("done", null)).toBe("");
  });

  it("shows its German label for a German page", () => {
    expect(actions("open", null, "de")).toContain("Stattdessen mit Claude Code ausführen");
  });

  it("asks first, with the task going back to the board, in either language", () => {
    const en = runAgentAsk(EN, run);
    expect(en).toMatchObject({ title: EN.runAgent, body: EN.runAgentBody, keep: EN.cancelKeep, confirm: EN.runAgent, done: "The task goes to Claude Code." });
    expect(en.body).toContain("The task goes back to the board and Claude Code takes it.");
    expect(runAgentAsk(DE, run).body).toContain("Die Aufgabe geht zurück aufs Board");
    expect(runAgentAsk(DE, run).done).toBe("Die Aufgabe geht an Claude Code.");
  });
});
