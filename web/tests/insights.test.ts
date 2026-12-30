// The Insights page (#100): days in the reader's time zone, a row of each kind with its people, the side bar showing Insights above Tasks
// only where the hub has the search, and hasInsights keeping a 404 and asking again after anything else. Fake hub data, made up.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Insight } from "@/client/types";
import { askPage, byDay, peopleOf } from "@/app/insights/insights";
import { forgetInsights, hasInsights } from "@/components/shell/has-insights";
import { copyFor } from "@/components/copy";
import { longDay } from "@/components/dates";
import { sideLists } from "@/components/shell/side-lists";
import { hub } from "./fake-hub";

// The links move through the app's router; rendered on their own, there is none.
vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => "/insights",
    useSearchParams: () => new URLSearchParams(),
  };
});

const { InsightRow } = await import("@/app/insights/InsightsView");
const { Sidebar } = await import("@/components/shell/Sidebar");

const EN = copyFor("en");
const DE = copyFor("de");
const when = (at: string) => at.slice(11, 16);
const BERLIN = "Europe/Berlin";
const EVENING = "2026-12-26T22:30:00Z";
const LATE = "2026-12-26T23:30:00Z";
const BUILDER = "api-builder";
const INSIGHTS_LINK = 'href="/insights"';

/** An insight with the fields the rows read, overridden as a test needs. */
const insight = (over: Partial<Insight> = {}): Insight => ({
  kind: "message",
  id: "i1",
  time: EVENING,
  workspace: { id: "w1", name: "Home" },
  agent: { id: "lead", name: "lead", person: "ana" },
  to: [],
  what: "Hello",
  what_cut: false,
  why: null,
  against: null,
  state: null,
  result: null,
  result_cut: false,
  ended: null,
  path: null,
  ...over,
});

afterEach(() => {
  forgetInsights();
  vi.unstubAllGlobals();
});

describe("byDay", () => {
  it("puts an instant on the day it falls on in Europe/Berlin", () => {
    const groups = byDay([insight({ time: EVENING }), insight({ id: "i2", time: LATE })], BERLIN);
    expect(groups.map(g => [g.day, g.items.map(i => i.id)])).toEqual([
      ["2026-12-26", ["i1"]],
      ["2026-12-27", ["i2"]],
    ]);
  });

  it("keeps the order given, inside a day and between days", () => {
    const groups = byDay([insight({ id: "a", time: LATE }), insight({ id: "b", time: EVENING }), insight({ id: "c", time: "2026-12-26T22:00:00Z" })], BERLIN);
    expect(groups.map(g => [g.day, g.items.map(i => i.id)])).toEqual([
      ["2026-12-27", ["a"]],
      ["2026-12-26", ["b", "c"]],
    ]);
  });

  it("keeps a day that goes on from one page into the next as one group", () => {
    const page1 = [insight({ id: "a", time: LATE })];
    const page2 = [insight({ id: "b", time: "2026-12-27T01:00:00Z" })];
    const groups = byDay([...page1, ...page2], BERLIN);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.items.map(i => i.id)).toEqual(["a", "b"]);
  });
});

describe("hasInsights", () => {
  it("asks the search with limit 1, and keeps a 404 as false", async () => {
    const asked = hub([404, {}]);
    await expect(hasInsights()).resolves.toBe(false);
    await expect(hasInsights()).resolves.toBe(false);
    expect(asked).toEqual([["GET", "/api/v1/search?limit=1", undefined]]);
  });

  it("says nothing after a 500 and asks again the next time", async () => {
    const asked = hub([500, {}], [200, { items: [], next: null }]);
    await expect(hasInsights()).resolves.toBe(null);
    await expect(hasInsights()).resolves.toBe(true);
    expect(asked).toHaveLength(2);
  });

  it("gives true for a 200", async () => {
    hub([200, { items: [], next: null }]);
    await expect(hasInsights()).resolves.toBe(true);
  });
});

describe("an Insights row", () => {
  const row = (item: Insight, t = EN, href = "/insights?id=i1", current = false) =>
    renderToStaticMarkup(createElement(InsightRow, { item, t: t.insights, states: t.tasks.states, when, href, current }));

  it("names a message's sender and all its recipients", () => {
    const html = row(
      insight({
        to: [
          { id: "a", name: BUILDER, person: "ana" },
          { id: "r", name: "reviewer", person: "ben" },
        ],
      }),
    );
    expect(html).toContain(`lead to ${BUILDER}, reviewer`);
    expect(html).toContain(EN.insights.kinds.message);
    expect(html).toContain("Home");
  });

  it("leaves out a null agent, workspace and unnamed recipient, without a stray to", () => {
    const html = row(insight({ agent: null, workspace: null, to: [{ id: "x", name: null, person: null }] }));
    expect(html).not.toContain("null");
    expect(html).not.toContain(" to ");
    expect(html).toContain(EN.insights.kinds.message);
  });

  it("links the row's text to the insight, not the task's page, and shows its state", () => {
    const html = row(insight({ kind: "task", state: "claimed", path: "/tasks/t1", what: "Fix the link" }), EN, "/insights?id=i1", true);
    expect(html).toContain('href="/insights?id=i1"');
    expect(html).not.toContain("/tasks/t1");
    expect(html).toContain('aria-current="true"');
    expect(html).toContain("data-row-link");
    expect(html).toContain(">In progress<");
    expect(html).toContain('data-variant="neutral"');
  });

  it("shows an entry as a Journal row, in German too", () => {
    expect(row(insight({ kind: "entry", what: "Noted it" }))).toContain("Journal");
    expect(row(insight({ kind: "message" }), DE)).toContain("Nachricht");
  });
});

describe("the side bar's Insights", () => {
  const side = (insights: boolean, tasks: boolean) =>
    renderToStaticMarkup(
      createElement(Sidebar, {
        t: EN,
        here: { nav: "insights" },
        lists: sideLists([], [], [], EN, null),
        top: null,
        foot: null,
        search: async () => ({}) as never,
        tasks,
        insights,
      }),
    );

  it("shows Insights above Tasks only where the hub has it", () => {
    const shown = side(true, true);
    expect(shown.indexOf(INSIGHTS_LINK)).toBeLessThan(shown.indexOf('href="/tasks"'));
    expect(shown).toMatch(new RegExp(`${INSIGHTS_LINK.replaceAll("/", "\\/")} aria-current="page"`));
    expect(side(false, true)).not.toContain(INSIGHTS_LINK);
    expect(side(false, true)).toContain('href="/tasks"');
  });
});

/** The keys of a copy object, as paths, so English and German can be compared. */
const keysOf = (value: unknown, prefix = ""): string[] =>
  value && typeof value === "object"
    ? Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => keysOf(v, prefix ? `${prefix}.${k}` : k))
    : [prefix];

describe("the Insights copy", () => {
  it("has the same keys in English and German", () => {
    expect(keysOf(DE.insights).sort()).toEqual(keysOf(EN.insights).sort());
  });

  it("gives a message's people without unnamed recipients", () => {
    expect(
      peopleOf(
        insight({
          to: [
            { id: "a", name: BUILDER, person: null },
            { id: "x", name: null, person: null },
          ],
        }),
      ),
    ).toEqual({
      from: "lead",
      to: [BUILDER],
    });
  });
});

describe("askPage", () => {
  it("asks 50 at a time, the next page with after, and keeps the hub's order", async () => {
    const [first, second] = [insight({ id: "b" }), insight({ id: "a" })];
    const asked = hub([200, { items: [first], next: "cursor 1" }], [200, { items: [second], next: null }]);
    expect(await askPage()).toEqual({ status: "ready", items: [first], next: "cursor 1" });
    expect(await askPage({}, "cursor 1")).toEqual({ status: "ready", items: [second], next: null });
    expect(asked.map(a => a[1])).toEqual(["/api/v1/search?limit=50", "/api/v1/search?limit=50&after=cursor+1"]);
  });

  it("tells a hub without the search from one that can't be reached", async () => {
    hub([404, {}], [500, {}]);
    expect(await askPage()).toEqual({ status: "unavailable" });
    expect(await askPage()).toEqual({ status: "unreachable" });
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
    expect(await askPage()).toEqual({ status: "unreachable" });
  });

  it("says noWorkspace for a 404 or a 403 while a workspace is asked for, and unavailable for a 404 without one", async () => {
    hub([404, {}], [403, {}], [404, {}], [403, {}]);
    expect(await askPage({ workspace: "w1" })).toEqual({ status: "noWorkspace" });
    expect(await askPage({ workspace: "w1" })).toEqual({ status: "noWorkspace" });
    expect(await askPage()).toEqual({ status: "unavailable" });
    expect(await askPage()).toEqual({ status: "unreachable" });
  });
});

it("writes a day's heading in the reader's language and time zone", () => {
  expect(longDay(LATE, "en", BERLIN)).toBe("December 27, 2026");
  expect(longDay(LATE, "de", BERLIN)).toBe("27. Dezember 2026");
  expect(longDay(LATE, "en", "UTC")).toBe("December 26, 2026");
});
