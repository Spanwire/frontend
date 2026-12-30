// A task's page hook (#453): the task whole and what happened to it, read again whenever a task of its workspace changes (/api/live/tasks)
// or the person cancelled, handed back or finished it here (#466); its holder's session live from /api/live/sessions. The other tasks of
// its issue are read with it and re-read with every change of it (#170), one read at a time.
import { useCallback, useEffect, useRef, useState } from "react";
import { follow } from "@/client/hub";
import type { Event, SessionsList, SessionView, Task, TaskWhole } from "@/client/types";
import { cancelTask, finishTask, handBack, historyOf, readTask, runWithAgent, siblingsOfTask, type Outcome } from "./actions";
import { issueIdentity, type TasksCopy } from "./board";
import { mayFinish, useWho } from "./who";

/** A task's page as read: the task (null when there is none the person may see) and what happened to it. */
type Read = { id: string; task: TaskWhole | null; history: Event[] };

/** Reads a task and what happened to it; the other tasks of its issue are read separately, so the page is not blocked on paging for them. */
async function load(id: string): Promise<Read> {
  const task = await readTask(id);
  return { id, task, history: task ? await historyOf(task.workspace.id, task.id) : [] };
}

/**
 * A reader that never runs two reads at once (#170): the function it returns reads `input` and tells `done` the answer; while a read
 * runs, calling it again only remembers that one more read must follow, and that read takes the latest input.
 */
export function oneAtATime<I, O>(ask: (input: I) => Promise<O>, done: (input: I, output: O) => void): (input: I) => void {
  let latest: I | undefined;
  let busy = false;
  let queued = false;
  const run = (input: I) => {
    busy = true;
    const after = () => {
      busy = false;
      if (queued && latest !== undefined) {
        queued = false;
        run(latest);
      }
    };
    ask(input).then(output => {
      after();
      done(input, output);
    }, after);
  };
  return input => {
    latest = input;
    if (busy) {
      queued = true;
      return;
    }
    run(input);
  };
}

/**
 * The other tasks of this task's issue (#170): read once per task, and again with every new read of it — a /api/live/tasks change, or a
 * cancel, hand back or finish here. Two reads never run at once: a change during a read queues one more read after it. The last read
 * stays shown until a new one arrives, so the page never waits for one.
 */
function useSiblings(task: TaskWhole | undefined | null): { tasks: Task[]; more: boolean } {
  const [read, setRead] = useState<{ key: string; tasks: Task[]; more: boolean } | null>(null);
  const key = task ? `${task.id}:${task.workspace.id}:${task.issue ? issueIdentity(task.issue) : ""}` : null;
  const reader = useRef<((task: TaskWhole) => void) | null>(null);
  if (reader.current == null) {
    reader.current = oneAtATime(siblingsOfTask, (t, r) =>
      setRead({ key: `${t.id}:${t.workspace.id}:${issueIdentity(t.issue!)}`, tasks: r.tasks, more: r.more }),
    );
  }
  useEffect(() => {
    if (task?.issue) {
      reader.current!(task);
    }
    // `task` changes identity on every read; every read of the task re-reads the siblings.
  }, [task]);
  return read?.key === key ? { tasks: read.tasks, more: read.more } : { tasks: [], more: false };
}

/** The person's sessions, live. */
function useSessions() {
  const [sessions, setSessions] = useState<SessionView[]>([]);
  useEffect(() => {
    const show = (list: SessionsList) => {
      setSessions(list.sessions);
    };
    return follow("/api/live/sessions", { sessions: show });
  }, []);
  return sessions;
}

/** The task as read, and `again` to read it anew (which reads its siblings again too, #170). */
function useRead(id: string) {
  const [read, setRead] = useState<Read | null>(null);
  const [tick, setTick] = useState(0);
  const again = useCallback(() => setTick(n => n + 1), []);
  useEffect(() => {
    let live = true;
    load(id).then(r => {
      if (live) {
        setRead(r);
      }
    });
    return () => {
      live = false;
    };
  }, [id, tick]);
  return { read, again };
}

/** The task, undefined while it is read, null when there is none the person may see. */
export function useTask(id: string, t: TasksCopy) {
  const { read, again } = useRead(id);
  const sessions = useSessions();
  const who = useWho();
  const task = read?.id === id ? read.task : undefined;
  const siblings = useSiblings(task);
  const workspace = task?.workspace.id;
  useEffect(() => {
    if (!workspace) {
      return undefined;
    }
    return follow("/api/live/tasks", { tasks: again }, { workspace });
  }, [workspace, again]);
  const claim = task?.claim ?? 0;
  const cancel = useCallback(() => cancelTask(id).finally(again), [id, again]);
  const back = useCallback(() => handBack(id, claim).finally(again), [id, claim, again]);
  // Only a claimed task has a claim to send; an open one goes back to the board without it.
  const claimed = task?.state === "claimed" ? task.claim : undefined;
  const runAgent = useCallback(() => runWithAgent(id, "claude-code", claimed).finally(again), [id, claimed, again]);
  // Finished or refused, the page reads the task again: a 409 shows it as it is now.
  const finish = useCallback((outcome: Outcome, result: string) => finishTask({ id, claim, outcome, result }, t).finally(again), [id, claim, t, again]);
  const finishes = !!task && mayFinish(task, who);
  return {
    task,
    history: task ? (read?.history ?? []) : [],
    siblings,
    sessions,
    cancel,
    handBack: back,
    runAgent,
    finish: finishes ? finish : undefined,
  };
}
