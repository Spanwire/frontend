// Whether the hub has tasks (#453): a hub from before Spanwire ADR 0090 answers 404 on /api/v1/tasks, and then the side bar shows no Tasks
// and nothing else changes. The asking and keeping live in hub-has.ts, shared with insights.
import { call } from "@/client/hub";
import { ASK_AGAIN_MS, askUntilKnown, hubHas } from "./hub-has";

export { ASK_AGAIN_MS, askUntilKnown };

/** The tasks question, asked of the hub through hub-has. */
const TASKS = hubHas(() => call("listTasks", { query: { limit: 1 } }));

/** Asks the hub whether it has tasks: true, false (it answered 404), or null when the answer said nothing; a yes or no is kept. */
export function hasTasks(): Promise<boolean | null> {
  return TASKS.has();
}

/** Forgets the answer, for tests. */
export function forgetTasks() {
  TASKS.forget();
}

/** Whether the hub has tasks: undefined while asked, null after an answer that said nothing (asked again every 10 seconds). */
export function useTasksKnown(): boolean | null | undefined {
  return TASKS.useKnown();
}

/** Whether the side bar shows Tasks: only once the hub said it has them. */
export const useHasTasks = (): boolean => useTasksKnown() === true;
