// The side bar's search (ADR 0059): while the person types, the sessions, the messages, the tasks and the journal entries that match, a
// few of each, through the hub's API (#316). Enter opens every match in Insights.
import { call } from "@/client/hub";
import type { Insight, SessionView } from "@/client/types";
import { conversationOf, sessionsByAgent } from "@/app/messages/party";
import { insightsHref } from "@/app/insights/filter";
import { sessionHref, sessionMatches } from "@/app/sessions/session-text";

/** How many of each kind the search shows. */
const SHOWN = 6;

/** A session the search found: where it opens, its name, its station and its state, or archived for an archived one (#337). */
export type FoundSession = { href: string; name: string; station: string; state: SessionView["state"] | "archived" };
/** A message the search found: the chat it opens, who it is with, its text and when. */
export type FoundMessage = { id: string; href: string; with: string; text: string; at: string };
/** A task the search found: its page, its text, and its state as the hub spells it. */
export type FoundTask = { href: string; name: string; state: string };
/** A journal entry the search found: the insight it opens in Insights, its text, and its workspace. */
export type FoundEntry = { href: string; name: string; under: string };
/** What the search found. */
export type Found = { sessions: FoundSession[]; messages: FoundMessage[]; tasks: FoundTask[]; entries: FoundEntry[] };

const NOTHING: Found = { sessions: [], messages: [], tasks: [], entries: [] };

/** The tasks or the journal entries that match `q` through the hub's searchEverything; none when the hub refuses or cannot be reached. */
async function hubKind(q: string, kind: "task" | "entry"): Promise<Insight[]> {
  try {
    const r = await call("searchEverything", { query: { words: q, kind, limit: SHOWN } });
    return r.ok ? r.value.items : [];
  } catch {
    return [];
  }
}

/** The sessions, messages, tasks and journal entries that match `query` for the person `you` (their handle) among `all` their sessions. */
export async function searchEverything(query: string, you: string, all: SessionView[]): Promise<Found> {
  const q = query.trim();
  if (!q) {
    return NOTHING;
  }
  const [found, tasks, entries] = await Promise.all([call("searchMessages", { query: { query: q, limit: SHOWN } }), hubKind(q, "task"), hubKind(q, "entry")]);
  // A message with one of the person's driven sessions opens that session's page, where its conversation is.
  const driven = sessionsByAgent(all);
  const sessions = all.filter(x => sessionMatches(x, q.toLowerCase())).slice(0, SHOWN);
  const messages = found.ok ? found.value.messages : [];
  return {
    sessions: sessions.map(x => ({ href: sessionHref(x), name: x.label, station: x.station, state: x.archived ? "archived" : x.state })),
    messages: messages.flatMap(m => {
      const open = conversationOf({ agent: m.from, person: m.from_person }, [{ agent: m.to, person: m.to_person }], you, driven);
      return open ? [{ id: m.id, href: open.href, with: open.with, text: m.text, at: m.created_at }] : [];
    }),
    tasks: tasks.map(x => ({ href: `/tasks/${x.id}`, name: x.what, state: x.state ?? "" })),
    entries: entries.map(x => ({ href: insightsHref({ q }, x.id), name: x.what, under: x.workspace?.name ?? "" })),
  };
}
