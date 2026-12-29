// Which session started another (#151, Spanwire ADR 0133): the hub's startedBy.session names the starter agent's session by its station and
// its full or 8-character short id. A session another session started is that session's worker, handled on its page; only the sessions a
// person interacts with are listed on their own.
import type { SessionView } from "@/client/types";

/** Whether `x` is the session `ref` names: on its station, by its full id or by its short one. */
function isSession(x: SessionView, ref: { stationId: string; sessionId: string }): boolean {
  if (x.stationId !== ref.stationId) {
    return false;
  }
  const id = ref.sessionId;
  return x.sessionId === id || x.shortId === id || (id.length === SHORT && x.sessionId.startsWith(id));
}

/** How long a session's short id is. */
const SHORT = 8;

/** The listed, unarchived session that started `x`, or null: started by a person, by an agent in no session, or by a session not listed. */
export function startedFrom(x: SessionView, all: SessionView[]): SessionView | null {
  const ref = x.startedBy?.session;
  if (!ref) {
    return null;
  }
  return all.find(s => s !== x && !s.archived && isSession(s, ref)) ?? null;
}

/**
 * Whether `x` is a worker kept off the lists: a listed session started it, and following the starters up reaches a session that is listed
 * on its own. A chain that runs in a circle lists `x`, so that nothing is left without a way to it.
 */
export function isWorker(x: SessionView, all: SessionView[]): boolean {
  const seen = new Set<SessionView>([x]);
  let at = startedFrom(x, all);
  while (at) {
    if (seen.has(at)) {
      return false;
    }
    seen.add(at);
    at = startedFrom(at, all);
  }
  return seen.size > 1;
}

/** Whether `x` waits on the person: a prompt or question open, or work not saved. Such a session is always listed under Needs you. */
export const waitsOnPerson = (x: SessionView): boolean => x.state === "needs_you" || x.state === "unsaved";
