// The shell's logic apart from its components (#316): the side bar's lists from the sessions and chats, where it marks what is open, and
// the search over the hub's API — sessions, messages, tasks and journal entries (#126).
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Conversation, SessionView } from "@/client/types";
import { copyFor } from "@/components/copy";
import { searchEverything } from "@/components/shell/search";
import { hereOf, sideLists } from "@/components/shell/side-lists";

const T = copyFor("en");

// The times the side bar's lists are tested at, as the hub writes them.
const AT_TEN = "2026-12-15T10:00:00Z";
const AT_NINE = "2026-12-15T09:00:00Z";
const AT_MIDNIGHT = "2026-12-15T00:00:00Z";
const AT_ONE = "2026-12-15T01:00:00Z";

/** A session with what the side bar reads of it. */
function session(over: Partial<SessionView>): SessionView {
  return {
    sessionId: "s",
    name: "s",
    kind: "driven",
    stationId: "box",
    station: "box",
    state: "done",
    statusSince: null,
    startedAt: null,
    title: null,
    shortId: null,
    agent: null,
    firstRequest: null,
    clones: [],
    ...over,
    // The hub labels every listed session (#417); here by its name, unless a test gives one.
    label: over.label ?? over.name ?? "s",
  } as SessionView;
}

/** A conversation with what the side bar reads of it. */
const chat = (agent: string, at: string, over: Partial<Conversation> = {}) =>
  ({ agent, person: "ana", key: `${agent}@ana`, unread: 0, session: null, last: { at }, ...over }) as Conversation;

/** The hub's message search, which the search stubs answer. */
const MESSAGES_URL = "/api/v1/messages?";

/** A fetch stub for the hub's search endpoints: messages for the message search, items for each kind of the everything search. */
function stubSearch(over: { messages?: unknown[]; tasks?: unknown[]; entries?: unknown[] } = {}) {
  return vi.fn(async (url: string) => {
    if (url.startsWith(MESSAGES_URL)) {
      return new Response(JSON.stringify({ messages: over.messages ?? [] }));
    }
    const items = url.includes("kind=task") ? (over.tasks ?? []) : (over.entries ?? []);
    return new Response(JSON.stringify({ items, next: null }));
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("the side bar's lists", () => {
  it("groups sessions by state, newest move first, and lists the chats that are not a session's", () => {
    const lists = sideLists(
      [
        session({ sessionId: "a", name: "a", state: "working", statusSince: AT_TEN }),
        session({ sessionId: "b", name: "b", state: "needs_you", statusSince: AT_NINE }),
        session({ sessionId: "c", name: "c", state: "unsaved", statusSince: "2026-12-15T11:00:00Z" }),
        session({ sessionId: "d", name: "d", state: "stopped", kind: "background" }),
        session({ sessionId: "e", name: "e", state: "done" }),
        session({ sessionId: "f", name: "f", state: "stopped", archived: true }),
      ],
      [chat("old", "2026-12-14T00:00:00Z"), chat("new", AT_MIDNIGHT, { unread: 2 }), chat("bound", AT_ONE, { session: { station: "box", session: "a" } })],
      [{ id: "box", online: true }],
      T,
    );
    expect(lists.groups.needsYou.map(x => [x.name, x.mark])).toEqual([
      ["c", "unsaved"],
      ["b", "waits"],
    ]);
    expect(lists.groups.working.map(x => [x.name, x.mark])).toEqual([["a", "working"]]);
    expect(lists.groups.stopped.map(x => [x.name, x.terminal])).toEqual([["d", true]]);
    expect(lists.groups.idle.map(x => [x.name, x.mark])).toEqual([["e", undefined]]);
    expect(lists.groups.chats.map(x => [x.name, x.mark])).toEqual([
      ["new", "unread"],
      ["old", undefined],
    ]);
    expect(lists.newSession).toBe("/sessions/box?start=session");
  });

  it("offers to add a station when none is online, and marks a session's page as here", () => {
    expect(sideLists([], [], [{ id: "box", online: false }], T).newSession).toBe("/sessions?add=station");
    expect(hereOf({ here: "s1", stationId: "b x", sessionId: "s1" })).toBe("/sessions/b%20x/s1");
    expect(hereOf({ here: "Agents", nav: "agents" })).toBeUndefined();
  });
});

describe("the side bar's lists with a workspace chosen (#122)", () => {
  /** An agent's workspaces as the hub lists them. */
  const inOne = [{ id: "w1", name: "One" }];
  const inTwo = [{ id: "w2", name: "Two" }];

  /** A chat with an agent in a workspace (#122). */
  const chatWith = (agent: string, at: string, workspaces: { id: string; name: string }[]) =>
    chat(agent, at, { agentInfo: { agent, person: "ana", kind: "coding", idle: false, workspaces } });

  it("with a workspace chosen, Working, Idle, Stopped and Chats list only what is in it (#122)", () => {
    const lists = sideLists(
      [
        session({ sessionId: "a", name: "a", state: "working", statusSince: AT_TEN, agentWorkspaces: inOne }),
        session({ sessionId: "b", name: "b", state: "working", statusSince: AT_NINE, agentWorkspaces: inTwo }),
        session({ sessionId: "c", name: "c", state: "done", agentWorkspaces: inOne }),
        session({ sessionId: "d", name: "d", state: "stopped", kind: "background", agentWorkspaces: inTwo }),
        session({ sessionId: "e", name: "e", state: "done" }),
      ],
      [chatWith("one", AT_MIDNIGHT, inOne), chatWith("two", AT_ONE, inTwo), chat("none", "2026-12-15T02:00:00Z")],
      [{ id: "box", online: true }],
      T,
      null,
      "w1",
    );
    expect(lists.groups.working.map(x => x.name)).toEqual(["a"]);
    expect(lists.groups.idle.map(x => x.name)).toEqual(["c"]);
    expect(lists.groups.stopped).toEqual([]);
    expect(lists.groups.chats.map(x => x.name)).toEqual(["one"]);
    // What is left out is still at hand, so that a pinned row of another workspace stays under Pinned.
    expect(lists.groups.elsewhere?.map(x => x.name)).toEqual(expect.arrayContaining(["b", "d", "e", "two", "none"]));
  });

  it("with a workspace chosen, Needs you still lists everything: sessions of other workspaces and of none (#122)", () => {
    const lists = sideLists(
      [
        session({ sessionId: "a", name: "a", state: "needs_you", statusSince: AT_TEN, agentWorkspaces: inTwo }),
        session({ sessionId: "b", name: "b", state: "unsaved", statusSince: AT_NINE }),
        session({ sessionId: "c", name: "c", state: "working", statusSince: "2026-12-15T08:00:00Z", agentWorkspaces: inTwo }),
      ],
      [chatWith("two", AT_ONE, inTwo)],
      [{ id: "box", online: true }],
      T,
      null,
      "w1",
    );
    expect(lists.groups.needsYou.map(x => x.name)).toEqual(["a", "b"]);
    expect(lists.groups.working).toEqual([]);
    expect(lists.groups.chats).toEqual([]);
  });

  it("with no workspace chosen, lists every session and chat", () => {
    const lists = sideLists(
      [
        session({ sessionId: "a", name: "a", state: "working", statusSince: AT_TEN, agentWorkspaces: inOne }),
        session({ sessionId: "b", name: "b", state: "done", agentWorkspaces: inTwo }),
      ],
      [chatWith("one", AT_MIDNIGHT, inOne), chatWith("two", AT_ONE, inTwo)],
      [{ id: "box", online: true }],
      T,
      null,
      null,
    );
    expect(lists.groups.working.map(x => x.name)).toEqual(["a"]);
    expect(lists.groups.idle.map(x => x.name)).toEqual(["b"]);
    expect(lists.groups.chats.map(x => x.name)).toEqual(["two", "one"]);
  });
});

describe("the side bar's search over sessions and messages", () => {
  it("finds sessions by name and messages through the hub, a message with a session's agent opening that session", async () => {
    const fetch = stubSearch({
      messages: [
        { id: "m1", from: "ana", from_person: "ana", to: "fixer", to_person: "ana", text: "go", created_at: "t1" },
        { id: "m2", from: "bot", from_person: "ben", to: "ana", to_person: "ana", text: "hi", created_at: "t2" },
      ],
    });
    vi.stubGlobal("fetch", fetch);
    const all = [session({ sessionId: "s1", name: "fix-login", agent: "fixer" }), session({ sessionId: "s2", name: "other" })];
    const found = await searchEverything(" fix ", "ana", all);
    expect(fetch.mock.calls.map(c => c[0])).toEqual([
      "/api/v1/messages?query=fix&limit=6",
      "/api/v1/search?words=fix&kind=task&limit=6",
      "/api/v1/search?words=fix&kind=entry&limit=6",
    ]);
    expect(found.sessions.map(x => x.name)).toEqual(["fix-login"]);
    expect(found.messages.map(m => [m.with, m.href])).toEqual([
      ["fixer", "/sessions/box/s1"],
      ["bot", "/messages?with=bot%40ben"],
    ]);
    expect(found.tasks).toEqual([]);
    expect(found.entries).toEqual([]);
  });

  it("finds archived sessions too, marked archived (#337)", async () => {
    vi.stubGlobal("fetch", stubSearch());
    const found = await searchEverything("old", "ana", [session({ sessionId: "s3", name: "old-fix", state: "stopped", archived: true })]);
    expect(found.sessions.map(x => [x.name, x.state])).toEqual([["old-fix", "archived"]]);
  });

  it("asks nothing for an empty query", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await searchEverything("  ", "ana", [])).toEqual({ sessions: [], messages: [], tasks: [], entries: [] });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("the side bar's search over tasks and entries (#126)", () => {
  it("finds tasks and journal entries through the everything search, each linking to its page", async () => {
    vi.stubGlobal(
      "fetch",
      stubSearch({
        tasks: [{ id: "t1", kind: "task", what: "fix the deploy", state: "open", workspace: null }],
        entries: [{ id: "e1", kind: "entry", what: "chose the new path", state: null, workspace: { id: "w1", name: "Ops" } }],
      }),
    );
    const found = await searchEverything("fix", "ana", []);
    expect(found.tasks).toEqual([{ href: "/tasks/t1", name: "fix the deploy", state: "open" }]);
    expect(found.entries).toEqual([{ href: "/insights?q=fix&id=e1", name: "chose the new path", under: "Ops" }]);
  });

  it("shows no tasks or entries when the hub refuses the everything search, and the messages still come", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.startsWith(MESSAGES_URL)
          ? new Response(
              JSON.stringify({ messages: [{ id: "m1", from: "ana", from_person: "ana", to: "fixer", to_person: "ana", text: "go", created_at: "t1" }] }),
            )
          : new Response(JSON.stringify({ error: "no such endpoint" }), { status: 404 }),
      ),
    );
    const found = await searchEverything("fix", "ana", []);
    expect(found.messages.map(m => m.with)).toEqual(["fixer"]);
    expect(found.tasks).toEqual([]);
    expect(found.entries).toEqual([]);
  });

  it("shows no tasks or entries when the hub cannot be reached for them", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.startsWith(MESSAGES_URL)) {
          return new Response(JSON.stringify({ messages: [] }));
        }
        throw new Error("network is down");
      }),
    );
    const found = await searchEverything("fix", "ana", []);
    expect(found).toEqual({ sessions: [], messages: [], tasks: [], entries: [] });
  });
});
