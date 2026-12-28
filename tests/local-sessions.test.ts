// The sessions of one of this machine's stations on its page (#130): read only from its door, the ones that need the person first, each row
// with the id the side bar's Needs you links to, and no station column — the table is of one station.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { DoorSession, LocalStation } from "@/client/local";
import { copyFor } from "@/components/copy";

vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return { useRouter: () => router, usePathname: () => "/sessions", useSearchParams: () => new URLSearchParams() };
});

const { LocalSessions, orderedSessions } = await import("@/app/sessions/LocalSessions");

const T = copyFor("en").sessions;

const session = (sessionId: string, over: Partial<DoorSession> = {}): DoorSession => ({
  sessionId,
  shortId: sessionId.slice(0, 8),
  name: sessionId,
  status: "waiting",
  state: "working",
  stateReason: "",
  firstRequest: null,
  cwd: "/home/you/projects",
  kind: "terminal",
  ...over,
});

const door = (name: string, sessions: DoorSession[]): LocalStation => ({
  name,
  held: [],
  approves: false,
  boundary: "local",
  version: "0.12.0",
  protocol: 2,
  tokenPrefix: null,
  sessions,
  needsYou: sessions.filter(s => s.state === "needs_you").length,
  error: null,
  settings: { allowBypass: false, defaultMode: "auto" },
  door: "open",
});

describe("the sessions of this machine's station on its page", () => {
  it("lists the ones that need the person first, the door's order else", () => {
    const apple = door("apple", [
      session("working-1"),
      session("wrike-28", { state: "needs_you" }),
      session("stopped-1", { state: "stopped", status: "stopped" }),
      session("unsaved-1", { state: "unsaved" }),
    ]);
    expect(orderedSessions([apple]).map(r => r.x.sessionId)).toEqual(["wrike-28", "unsaved-1", "working-1", "stopped-1"]);
  });

  it("shows each session once, with the id the side bar links to, a driven one's name to its page, and no station column", () => {
    const apple = door("apple", [session("wrike-28", { state: "needs_you" }), session("driven-1", { kind: "driven" })]);
    const out = renderToStaticMarkup(createElement(LocalSessions, { stations: [apple], t: T }));
    expect(out).toContain(`aria-label="${T.localSessions}"`);
    expect(out).toContain('id="session-local-apple-wrike-28"');
    expect(out).toContain('data-testid="local-session"');
    expect(out).toMatch(/<a[^>]*href="\/local\/apple\/driven-1"/);
    // The table is of one station: no station column, so the heads are the session's, the state's, and the screen-reader-only actions'.
    expect(out).toContain(`>${T.colSession}</th>`);
    expect(out).toContain(`>${T.colState}</th>`);
    expect(out).toContain(`>${T.colActions}</span>`);
    expect(out).not.toContain(`>${T.colSessions}</th>`);
    expect(out).not.toContain(">apple</td>");
  });
});
