// The task pages' calls (#453, Spanwire ADR 0090): each one call to the hub as the person signed in, a refusal in the page's language.
import { call } from "@/client/hub";
import type { Event, Task, TaskWhole } from "@/client/types";
import { fill } from "@/components/fill";
import { done, given, type Done } from "../sessions/run-as";
import { siblingsOf, type TasksCopy } from "./board";

/** Adds a task to a workspace: its text, and the station and the agent only when one was chosen (else any that fits). */
export async function postTask(input: { text: string; workspace: string; station: string; agent: string }) {
  const body = given({ text: input.text, workspace: input.workspace, station: input.station, coding_agent: input.agent });
  return done(call("postTask", { body: { ...body, text: input.text } }));
}

/** Cancels a task; the hub stops the session it started for it. */
export async function cancelTask(id: string) {
  return done(call("cancelTask", { params: { task: id } }));
}

/**
 * Gives a task to another coding agent (Spanwire #657): the hub puts it back on the board for that agent. `claim` is sent only for a claimed
 * task, so a page that is behind can't move a newer claim; the hub refuses (409) while the task's session still runs.
 */
export async function runWithAgent(id: string, codingAgent: "claude-code", claim: number | undefined) {
  const body = { coding_agent: codingAgent, ...(claim === undefined ? {} : { claim }) };
  return done(call("changeTaskAgent", { params: { task: id }, body }));
}

/** Hands a task back, open again: only while `claim` is still its claim, so a page that is behind can't free a newer one. */
export async function handBack(id: string, claim: number) {
  return done(call("releaseTask", { params: { task: id }, body: { claim } }));
}

/** How a person ends a task in progress: done, or failed. */
export type Outcome = "done" | "failed";

/**
 * A task in progress finished by a person, in place of a session that never reported: only while `claim` is still its claim. A refusal
 * in plain words: 403 for who may not (only the poster's person or an admin of the workspace), 409 when the task ended in the meantime.
 */
export async function finishTask(input: { id: string; claim: number; outcome: Outcome; result: string }, t: TasksCopy): Promise<Done<unknown>> {
  const line = input.result.trim();
  const body = { claim: input.claim, outcome: input.outcome, ...(line ? { result: line } : {}) };
  const r = await call("finishTask", { params: { task: input.id }, body });
  if (r.ok || (r.status !== 403 && r.status !== 409)) {
    return done(Promise.resolve(r));
  }
  return { ok: false, error: r.status === 403 ? t.finish.notYours : t.finish.tooLate };
}

/** Finishing a task of the board as its card offers it; the live board shows what came of it. */
export const finishFor = (t: TasksCopy) => (task: Pick<Task, "id" | "claim">) => (outcome: Outcome, result: string) =>
  finishTask({ id: task.id, claim: task.claim, outcome, result }, t);

/** A task whole; null when there is none the person may see. */
export async function readTask(id: string): Promise<TaskWhole | null> {
  const r = await call("getTask", { params: { task: id } });
  return r.ok ? r.value : null;
}

/** How many pages of listTasks siblingsOfTask reads at most, so the task page never waits through a whole workspace's history. */
export const SIBLING_PAGES = 5;

/** How many tasks siblingsOfTask searches at most: SIBLING_PAGES pages of 200. */
export const SIBLING_SEARCHED = SIBLING_PAGES * 200;

/**
 * The other tasks of this task's issue in its workspace, via listTasks (the hub has no operation by issue), paging at most SIBLING_PAGES
 * pages of 200, stopping at a short page. `more` says whether it stopped at SIBLING_PAGES full pages: older tasks then went unsearched.
 */
export async function siblingsOfTask(task: TaskWhole): Promise<{ tasks: Task[]; more: boolean }> {
  if (!task.issue) {
    return { tasks: [], more: false };
  }
  const found: Task[] = [];
  let before: string | undefined;
  for (let page = 0; page < SIBLING_PAGES; page++) {
    const r = await call("listTasks", { query: { workspace: task.workspace.id, limit: 200, ...(before ? { before } : {}) } });
    if (!r.ok) {
      return { tasks: found, more: false };
    }
    found.push(...siblingsOf(task, r.value.tasks));
    if (r.value.tasks.length < 200) {
      return { tasks: found, more: false };
    }
    before = r.value.tasks.at(-1)?.id;
    if (!before) {
      return { tasks: found, more: false };
    }
  }
  return { tasks: found, more: true };
}

/** What happened to a task: its workspace's task activity, the newest 200 entries, this task's oldest first. */
export async function historyOf(workspaceId: string, taskId: string): Promise<Event[]> {
  const r = await call("listEvents", { params: { workspaceId }, query: { category: "tasks", limit: 200 } });
  return r.ok ? r.value.events.filter(e => e.data.task === taskId).reverse() : [];
}

/** Whether a task's end was a person's (finishTask), not its holder's own report: someone other than the holder ended it. */
function personFinished(e: Pick<Event, "type" | "data">): boolean {
  return (e.type === "task.done" || e.type === "task.failed") && typeof e.data.by === "string" && e.data.by !== e.data.holder;
}

/** One entry of a task's activity in words: who did what; a kind this page doesn't know yet by its name. */
export function eventText(e: Pick<Event, "type" | "data">, t: TasksCopy): string {
  const template = personFinished(e) ? t.finish[e.type === "task.done" ? "eventDone" : "eventFailed"] : t.events[e.type];
  if (!template) {
    return e.type;
  }
  const word = (key: string) => (typeof e.data[key] === "string" ? (e.data[key] as string) : t.someone);
  return fill(template, { by: word("by"), holder: word("holder"), why: word("why") });
}

/** A station's setting for tasks: on, only when no other station is available (last), or off; how many at once, null for automatic; whether a waiting task may wake the machine (#322). */
export async function saveTaskSetting(stationId: string, tasks: "on" | "last" | "off", tasksAtOnce: number | null, wakeForTasks: boolean) {
  return done(call("editStation", { params: { station: stationId }, body: { tasks, tasksAtOnce, wakeForTasks } }));
}
