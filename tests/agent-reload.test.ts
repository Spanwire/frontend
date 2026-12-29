// Reloading an agent's session from its page (web#128) and getting from a session back to the one it goes on from (web#110).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReloadNeeded } from "@/app/agents/AgentInspector";
import { AgentReload } from "@/app/agents/AgentReload";
import { agentForms } from "@/app/agents/agents";
import { addsTools } from "@/app/agents/grants";
import { readDrivenPage } from "@/app/sessions/[station]/[session]/session-page";
import type { SessionView } from "@/client/types";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

const T = copyFor("en");
const OFF = { start: false, startStations: null, read: "off", answer: "off", stop: "off" } as const;

afterEach(() => vi.unstubAllGlobals());

describe("a change of rights", () => {
  it("needs a reload when it switches a right on, which adds tools", () => {
    expect(addsTools(OFF, { start: true })).toBe(true);
    expect(addsTools(OFF, { read: "own" })).toBe(true);
    expect(addsTools(OFF, { stop: "all" })).toBe(true);
  });

  it("needs none when it switches one off or only widens or narrows its reach", () => {
    expect(addsTools({ ...OFF, start: true }, { start: false })).toBe(false);
    expect(addsTools({ ...OFF, read: "own" }, { read: "all" })).toBe(false);
    expect(addsTools({ ...OFF, answer: "all" }, { answer: "off" })).toBe(false);
    expect(addsTools(OFF, { startStations: ["st1"] })).toBe(false);
  });
});

describe("reloading from the agent's page", () => {
  const session = { sessionId: "s1", stationId: "st1", kind: "driven", stationOnline: true, stopped: false, status: "idle" } as SessionView;
  const shown = (x: SessionView | undefined) => renderToStaticMarkup(createElement(AgentReload, { x, action: async () => ({ ok: true as const }), t: T }));

  it("offers it for an idle session", () => {
    expect(shown(session)).toContain(T.agentsPage.reload);
  });

  it("says why not while the session is busy", () => {
    expect(shown({ ...session, status: "working" })).toContain(T.agentsPage.reloadBusy);
    expect(shown({ ...session, status: "waiting" })).not.toContain("<button");
  });

  it("offers nothing for a session it can't reload", () => {
    expect([undefined, { ...session, stopped: true }, { ...session, stationOnline: false }].map(shown)).toEqual(["", "", ""]);
  });

  it("is said next to the switches once one was switched on", () => {
    const html = renderToStaticMarkup(createElement(ReloadNeeded, { x: session, action: async () => ({ ok: true as const }), t: T }));
    expect(html).toContain(T.agentsPage.reloadNeeded);
    expect(html).toContain(T.agentsPage.reload);
  });

  it("asks the hub to reload that session on its station", async () => {
    const asked = hub([200, { reloaded: "s1", station: "laptop" }]);
    const form = new FormData();
    form.set("session", "s1");
    form.set("station", "st1");
    await agentForms(T, vi.fn()).reload(null, form);
    expect(asked).toEqual([["POST", "/api/v1/sessions/s1/reload", { station: "st1" }]]);
  });
});

describe("the session a session goes on from", () => {
  const state = { session: { sessionId: "new", stationId: "st1", codingAgent: { id: "claude" } } };
  const read = async (sessions: unknown[]) => {
    hub([200, state], [200, { sessions, stations: [] }], [200, { workspaces: [] }]);
    return (await readDrivenPage("st1", "new"))?.continues;
  };

  it("is the one that says it continued as this one", async () => {
    expect(await read([{ sessionId: "old", continuedAs: "new" }])).toBe("old");
  });

  it("is none for every other session", async () => {
    expect(await read([{ sessionId: "other", continuedAs: null }])).toBeNull();
  });
});
