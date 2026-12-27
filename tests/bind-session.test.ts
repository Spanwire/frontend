// Binding an agent to a running session from the Agents page (#82): which sessions the picker offers, newest first, and the picker itself.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BindForm, free, type Bindable } from "@/app/agents/BindSession";
import { copyFor } from "@/components/copy";

const EN = copyFor("en");
const noop = async () => null;

/** A session as the picker sees it. */
function session(id: string, label: string, more: Partial<Bindable> = {}): Bindable {
  return { sessionId: id, stationId: "st1", station: "box", label, agent: null, stopped: false, startedAt: "2026-12-27T09:00:00Z", ...more };
}

describe("the sessions the picker offers", () => {
  it("leave out a stopped one and one an agent works as, newest first", () => {
    const old = session("s1", "old", { startedAt: "2026-12-25T09:00:00Z" });
    const taken = session("s2", "taken", { agent: "a2", startedAt: "2026-12-26T09:00:00Z" });
    const stopped = session("s3", "stopped", { stopped: true, startedAt: "2026-12-27T09:00:00Z" });
    const newest = session("s4", "newest");
    expect(free([old, taken, stopped, newest])).toEqual([newest, old]);
  });
});

describe("the picker", () => {
  it("offers each free session and says so when there is none", () => {
    const out = renderToStaticMarkup(createElement(BindForm, { sessions: [session("s1", "fix")], action: noop, t: EN }, null));
    expect(out).toContain('value="st1 s1"');
    expect(out).toContain("fix · box");
    const none = renderToStaticMarkup(createElement(BindForm, { sessions: [], action: noop, t: EN }, null));
    expect(none).toContain(EN.agentsPage.noFreeSession);
    expect(none).not.toContain("<select");
  });
});
