// Getting from an agent to its session and back (web#128): the agent's page names the session it is bound to as a link; the Stations
// list's row and the session page's header link the agent, when it is one of the person's own.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BoundSession } from "@/app/agents/AgentInspector";
import { agentOfSession, boundKey } from "@/app/agents/agents";
import { Intro } from "@/app/sessions/[station]/[session]/SessionPage";
import { AgentLine } from "@/app/sessions/Workspaces";
import type { SessionView } from "@/client/types";
import { copyFor } from "@/components/copy";

vi.mock("@/client/navigation", async original => ({ ...(await original()), useRouter: () => ({ push: () => {} }) }));

const T = copyFor("en");
const HREF = "/agents?id=a1";

describe("the agent bound to a session", () => {
  const x = { stationId: "st1", sessionId: "0123456789", shortId: "01234567" };

  it("is found by the full or the short id, on the same station only", () => {
    expect(agentOfSession(new Map([[boundKey("st1", "0123456789"), "a1"]]), x)).toBe("a1");
    expect(agentOfSession(new Map([[boundKey("st1", "01234567"), "a1"]]), x)).toBe("a1");
    expect(agentOfSession(new Map([[boundKey("st2", "01234567"), "a1"]]), x)).toBeUndefined();
  });
});

describe("a session's row", () => {
  const row = (href?: string) => renderToStaticMarkup(createElement(AgentLine, { agent: "fixer", href, places: [], t: T.sessions }));

  it("links its agent's name to the agent's page", () => {
    expect(row(HREF)).toMatch(/<a href="\/agents\?id=a1"[^>]*>agent fixer<\/a>/);
  });

  it("only names an agent that isn't the person's own", () => {
    expect(row()).toContain("agent fixer");
    expect(row()).not.toContain("<a ");
  });
});

describe("a session page's header", () => {
  const intro = `laptop${T.session.agentPart} · in ops`;
  const header = (href?: string) => renderToStaticMarkup(createElement(Intro, { intro, agent: { name: "fixer", href }, t: T.session }));

  it("puts the agent's name where the intro leaves room for it, linking to its page", () => {
    expect(header(HREF)).toMatch(/works as agent <a href="\/agents\?id=a1"[^>]*>fixer<\/a> · in ops/);
  });

  it("only names an agent that isn't the person's own", () => {
    expect(header()).toContain("works as agent fixer · in ops");
  });
});

describe("an agent's page", () => {
  const at = { stationId: "st1", station: "laptop", sessionId: "0123456789" };
  const found = (kind: string) => [{ ...at, kind, label: "release notes" } as SessionView];
  const shown = (sessions: SessionView[] | null) => renderToStaticMarkup(createElement(BoundSession, { at, sessions, t: T }));

  it("names the session it is bound to and links to its conversation", () => {
    expect(shown(found("driven"))).toMatch(/<a href="\/sessions\/st1\/0123456789"[^>]*>release notes on laptop<\/a>/);
  });

  it("links the session when the hub stored its short id", () => {
    const sessions = [{ ...found("driven")[0]!, shortId: "01234567" }];
    const short = renderToStaticMarkup(createElement(BoundSession, { at: { ...at, sessionId: "01234567" }, sessions, t: T }));
    expect(short).toContain('href="/sessions/st1/0123456789"');
  });

  it("links a session in a terminal to its row on the station's page", () => {
    expect(shown(found("interactive"))).toContain('href="/sessions/st1#session-0123456789"');
  });

  it("shows the short id, without a link, while the sessions are read or when it isn't among them", () => {
    expect(shown(null)).toBe("01234567 on laptop");
    expect(shown([])).toBe("01234567 on laptop");
  });
});
