// The insight in full beside the list (#102): which conversation a message's row offers (the one rule, tested through party.ts and the
// insight's own shape), the inspector's three kinds — the text kept as written, what is null left out with its label, a cut's note — and
// the row's link keeping the filters and the id. Fake data, made up.
import { DisplaySettings } from "next-app-kit-ui";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Conversation, Insight } from "@/client/types";
import { copyFor } from "@/components/copy";
import { FORMAT } from "@/components/dates";

// The links move through the app's router; rendered on their own, there is none.
vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => "/insights",
    useSearchParams: () => new URLSearchParams(),
  };
});

const { conversationOf } = await import("@/app/messages/party");
const { conversationFor, useConversations } = await import("@/app/insights/conversation");
const { InsightRow } = await import("@/app/insights/InsightsView");
const { InsightInspector } = await import("@/app/insights/InsightInspector");
const { insightsHref } = await import("@/app/insights/filter");

const EN = copyFor("en");
const when = (at: string) => at.slice(11, 16);
const YOU = "you";
/** Where fixer's driven session opens. */
const FIXER_SESSION = "/sessions/box/s1";
/** The person's driven sessions: fixer works as an agent on station box, session s1. */
const DRIVEN: Map<string, Conversation["session"]> = new Map([["fixer", { station: "box", session: "s1" }]]);

/** A search item as the hub sends it; a test overrides what it looks at. */
const item = (over: Partial<Insight> = {}): Insight => ({
  kind: "entry",
  id: "e1",
  time: "2026-12-03T19:14:00.000Z",
  workspace: { id: "w1", name: "Test home" },
  agent: { id: "a1", name: "bot@ben", person: "ben" },
  to: [],
  what: "Chose the plain list",
  what_cut: false,
  why: "So the reader decides",
  against: "The graph, because it hides",
  state: null,
  result: null,
  result_cut: false,
  ended: null,
  path: null,
  ...over,
});

/** Rendered as a page renders it, with the display settings the dates need around it. */
const html = (el: ReactElement) =>
  renderToStaticMarkup(
    createElement(DisplaySettings, { lang: "en", display: { timeZone: "UTC", theme: "light" }, format: FORMAT } as Parameters<typeof DisplaySettings>[0], el),
  );

describe("conversationOf", () => {
  it("opens the first named recipient's session when the person wrote it and the recipient is one of their agents", () => {
    const open = conversationOf({ agent: YOU, person: YOU }, [{ agent: "fixer", person: YOU }], YOU, DRIVEN);
    expect(open).toEqual({ href: FIXER_SESSION, with: "fixer" });
  });

  it("skips a recipient without a name or a person, and opens nothing when none is left", () => {
    expect(conversationOf({ agent: YOU, person: YOU }, [{ agent: null, person: null }], YOU, DRIVEN)).toBeNull();
    expect(
      conversationOf(
        { agent: YOU, person: YOU },
        [
          { agent: "ghost", person: null },
          { agent: "fixer", person: YOU },
        ],
        YOU,
        DRIVEN,
      ),
    ).toEqual({ href: FIXER_SESSION, with: "fixer" });
  });

  it("opens the sender's chat when someone else wrote it, and the chat even when their agent has a session here", () => {
    const drivenWithBot: Map<string, Conversation["session"]> = new Map([["bot", { station: "box", session: "s9" }]]);
    expect(conversationOf({ agent: "bot", person: "ben" }, [{ agent: YOU, person: YOU }], YOU, DRIVEN)).toEqual({
      href: "/messages?with=bot%40ben",
      with: "bot",
    });
    expect(conversationOf({ agent: "bot", person: "ben" }, [], YOU, drivenWithBot)).toEqual({ href: "/messages?with=bot%40ben", with: "bot" });
  });

  it("takes the recipient when the hub does not say who wrote it", () => {
    expect(conversationOf(null, [{ agent: "fixer", person: YOU }], YOU, DRIVEN)).toEqual({ href: FIXER_SESSION, with: "fixer" });
  });

  it("offers nothing when the other side has no name or no person", () => {
    expect(conversationOf({ agent: null, person: null }, [], YOU, DRIVEN)).toBeNull();
    expect(conversationOf({ agent: YOU, person: YOU }, [], YOU, DRIVEN)).toBeNull();
    expect(conversationOf({ agent: "fixer", person: null }, [], YOU, DRIVEN)).toBeNull();
  });
});

describe("conversationFor", () => {
  const message = item({
    kind: "message",
    id: "m1",
    what: "Price is rounded",
    why: null,
    against: null,
    agent: { id: "a1", name: YOU, person: YOU },
    to: [{ id: "u1", name: "fixer", person: YOU }],
  });

  it("stays hidden until the person's handle and their sessions are both known", () => {
    expect(conversationFor(message, null, DRIVEN)).toBeNull();
    expect(conversationFor(message, YOU, null)).toBeNull();
  });

  it("works the message's sender and recipients into the one rule", () => {
    expect(conversationFor(message, YOU, DRIVEN)).toEqual({ href: FIXER_SESSION, with: "fixer" });
    expect(conversationFor(item({ kind: "message", agent: null, to: [{ id: "u", name: null, person: null }] }), YOU, DRIVEN)).toBeNull();
  });
});

describe("the useConversations hook", () => {
  it("offers no link before the handle and the sessions are read", () => {
    const message = item({ kind: "message", id: "m1", why: null, against: null });
    function Probe() {
      const conversations = useConversations();
      const link = conversations(message);
      return createElement("span", null, link ? link.href : "none");
    }
    const markup = html(createElement(Probe));
    expect(markup).toContain(">none<");
    expect(markup).not.toContain("/sessions");
  });
});

describe("the message's inspector", () => {
  const message = item({
    kind: "message",
    id: "m1",
    what: "Price is rounded\nThe link is broken",
    why: null,
    against: null,
    to: [{ id: "u1", name: "fixer", person: YOU }],
  });

  it("names the sender and the recipients, keeps the text as written, and hides the conversation until it is known", () => {
    const markup = html(createElement(InsightInspector, { item: message, t: EN }));
    expect(markup).toContain(EN.insights.kinds.message);
    expect(markup).toContain(EN.insights.from);
    expect(markup).toContain("bot@ben");
    expect(markup).toContain(EN.chat.to);
    expect(markup).toContain("fixer");
    expect(markup).toContain(EN.insights.workspace);
    expect(markup).toContain("Test home");
    expect(markup).toContain("Price is rounded\nThe link is broken");
    expect(markup).toContain("whitespace-pre-wrap");
    expect(markup).toContain('data-testid="inspector"');
    expect(markup).not.toContain(EN.insights.openConversation);
  });

  it("shows < and > as text, never as markup", () => {
    const markup = html(createElement(InsightInspector, { item: item({ what: "a <b> tag & a > sign" }), t: EN }));
    expect(markup).toContain("&lt;b&gt;");
    expect(markup).toContain("&amp;");
    expect(markup).toContain("&gt;");
    expect(markup).not.toContain("<b>");
  });
});

describe("the task's inspector", () => {
  const task = item({
    kind: "task",
    id: "t1",
    what: "Fix the link",
    why: "It broke",
    against: null,
    state: "done",
    result: "Fixed the link",
    result_cut: false,
    ended: "2026-12-04T08:00:00.000Z",
    path: "/tasks/t1",
  });

  it("shows the state, the ending, the result and the way to the task's page", () => {
    const markup = html(createElement(InsightInspector, { item: task, t: EN }));
    expect(markup).toContain(">Done<");
    expect(markup).toContain("Fixed the link");
    expect(markup).toContain(EN.tasks.result);
    expect(markup).toContain("Dec 4, 2026");
    expect(markup).toContain('href="/tasks/t1"');
    expect(markup).toContain(EN.insights.openTask);
  });

  it("says the result is cut when the hub cut it, and that the task has the whole", () => {
    const markup = html(createElement(InsightInspector, { item: { ...task, result_cut: true }, t: EN }));
    expect(markup).toContain(EN.insights.onlyBeginning);
    expect(markup).toContain(EN.insights.linkHasWhole);
  });
});

describe("the entry's inspector", () => {
  it("shows what, why and the decision against when they are there", () => {
    const markup = html(createElement(InsightInspector, { item: item(), t: EN }));
    expect(markup).toContain("Chose the plain list");
    expect(markup).toContain(EN.insights.why);
    expect(markup).toContain("So the reader decides");
    expect(markup).toContain(EN.insights.against);
    expect(markup).toContain("The graph, because it hides");
  });

  it("keeps the line breaks of the why", () => {
    const markup = html(createElement(InsightInspector, { item: item({ why: "First\nSecond" }), t: EN }));
    expect(markup).toContain('<span class="whitespace-pre-wrap break-words">First\nSecond</span>');
  });

  it("leaves out what is null, with its label", () => {
    const markup = html(createElement(InsightInspector, { item: item(), t: EN }));
    expect(markup).not.toContain(EN.tasks.result);
    expect(markup).not.toContain(EN.insights.ended);
    expect(markup).not.toContain(EN.insights.openTask);
  });

  it("says only the beginning when the entry was cut, an entry having no link", () => {
    const markup = html(createElement(InsightInspector, { item: item({ what_cut: true }), t: EN }));
    expect(markup).toContain(EN.insights.onlyBeginning);
    expect(markup).not.toContain(EN.insights.linkHasWhole);
  });
});

describe("the row's link", () => {
  const href = insightsHref({ q: "hello", kind: "message" }, "e1");
  const row = (current: boolean) =>
    renderToStaticMarkup(createElement(InsightRow, { item: item(), t: EN.insights, states: EN.tasks.states, when, href, current }));

  it("keeps the filters and adds the id, marked as here, and the row is marked chosen beyond colour", () => {
    expect(href).toBe("/insights?q=hello&kind=message&id=e1");
    const markup = row(true);
    expect(markup).toContain('href="/insights?q=hello&amp;kind=message&amp;id=e1"');
    expect(markup).toContain('aria-current="true"');
    expect(markup).toContain("data-row-link");
    expect(markup).toContain('data-insight="e1"');
    expect(markup).toContain("ring-1");
  });

  it("is not here, and not marked, when another row is chosen", () => {
    const markup = row(false);
    expect(markup).not.toContain("aria-current");
    expect(markup).not.toContain("ring-1");
  });
});
