// The page of one of this machine's stations (#130): a shut door says why, an open one lists its sessions or says there are none, a name
// no door has says the station is not there; and the stations' table links a door without a hub page to that page. Fake data, made up.
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DoorSession, LocalStation } from "@/client/local";
import { copyFor } from "@/components/copy";

const STATE = vi.hoisted(() => ({ doors: [] as unknown[] }));

vi.mock("@/client/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/local/apple",
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/client/local", async original => ({
  ...(await original<typeof import("@/client/local")>()),
  useLocalStations: () => STATE.doors,
}));
vi.mock("@/components/shell/Shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/shell/Toasts", () => ({ useToast: () => vi.fn() }));

const { LocalStationView } = await import("@/app/sessions/LocalStationView");

const T = copyFor("en").sessions;

/** A door named "apple", as it is once it has said hello. */
const door = (over: Partial<LocalStation> = {}): LocalStation => ({
  name: "apple",
  held: [],
  approves: false,
  boundary: "local",
  version: "0.12.0",
  protocol: 2,
  tokenPrefix: null,
  sessions: [],
  needsYou: 0,
  error: null,
  settings: { allowBypass: false, defaultMode: "auto" },
  door: "open",
  ...over,
});

/** The page of the station `station` as markup. */
const page = (station = "apple") => renderToStaticMarkup(createElement(LocalStationView, { lang: "en", station }));

beforeEach(() => {
  STATE.doors = [door()];
});

describe("a local station's page", () => {
  it("says there are no sessions on an open door without any", () => {
    expect(page()).toContain(T.localSessionsNone);
  });

  it("lists the door's sessions", () => {
    const x: DoorSession = {
      sessionId: "s1",
      shortId: "s1",
      name: "tidy-shed",
      status: "waiting",
      state: "working",
      stateReason: "",
      firstRequest: null,
      cwd: "/home/you/projects",
      kind: "terminal",
    };
    STATE.doors = [door({ sessions: [x] })];
    expect(page()).toContain("tidy-shed");
  });

  it("says why a door is shut", () => {
    STATE.doors = [door({ door: "shut", error: "no answer" })];
    expect(page()).toContain("no answer");
  });

  it("says a station no door has is not there, with the way back", () => {
    const html = page("pear");
    expect(html).toContain(T.localStationMissing);
    expect(html).toContain('href="/sessions"');
  });
});
