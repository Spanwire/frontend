// The Insights page's filters (#101): the address round-trips, the hub query for each filter, the night span across the clock changes, a
// late answer being dropped, and the rendered filters. Fake hub data, made up.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { filterOf, insightsHref, latestOnly, queryOf, spanOf, type InsightsFilter } from "@/app/insights/filter";
import { copyFor } from "@/components/copy";
import type { Workspace } from "@/client/types";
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

const { InsightsFilters } = await import("@/app/insights/InsightsFilters");
const { heardText } = await import("@/app/insights/InsightsView");

const EN = copyFor("en");
const BERLIN = "Europe/Berlin";
const NOW = new Date("2026-12-27T11:00:00Z");
const WINTER_SINCE = "2026-12-26T21:00:00.000Z";

/** A workspace with the fields the filters read, overridden as a test needs. */
const workspace = (id: string, name: string): Workspace => ({ id, name, orgId: "o1", org: "Home", restricted: false, role: "admin", agents: 1, unread: 0 });

describe("filterOf and insightsHref", () => {
  const filters: InsightsFilter[] = [
    { q: "" },
    { q: "price is rounded & more" },
    { q: "hello", kind: "message" },
    { q: "", kind: "task", workspace: "w1" },
    { q: "", workspace: "w1", span: "night" },
    { q: "x", kind: "entry", workspace: "w2", span: "week" },
    { q: "", span: "day" },
  ];

  it("goes there and back for every filter, in the order q, kind, workspace, span", () => {
    for (const filter of filters) {
      expect(filterOf(new URLSearchParams(insightsHref(filter).slice("/insights".length + 1)))).toEqual(filter);
    }
    expect(insightsHref({ q: "x", kind: "task", workspace: "w1", span: "day" })).toBe("/insights?q=x&kind=task&workspace=w1&span=day");
    expect(insightsHref({ q: "" })).toBe("/insights");
    expect(insightsHref({ q: "", workspace: "w1" }, "m1")).toBe("/insights?workspace=w1&id=m1");
  });

  it("counts an unknown kind and span as none, and leaves empty values out", () => {
    expect(filterOf(new URLSearchParams("q=&kind=bogus&workspace=&span=month"))).toEqual({ q: "" });
    expect(filterOf(new URLSearchParams("kind=entry&span=night"))).toEqual({ q: "", kind: "entry", span: "night" });
  });

  it("keeps words with spaces and & through the address", () => {
    const filter = { q: "a b & c" };
    const href = insightsHref(filter);
    expect(href).toBe("/insights?q=a+b+%26+c");
    expect(filterOf(new URLSearchParams(href.split("?")[1]!))).toEqual(filter);
  });
});

describe("queryOf", () => {
  it("sends nothing for an empty filter", () => {
    expect(queryOf({ q: "" }, NOW, BERLIN)).toEqual({});
  });

  it("sends the words as words, and the kind and workspace as given", () => {
    expect(queryOf({ q: "price", kind: "task", workspace: "w1" }, NOW, BERLIN)).toEqual({ words: "price", kind: "task", workspace: "w1" });
  });

  it("sends a day as the last 24 hours and a week as the last 7 days, without an end", () => {
    expect(queryOf({ q: "", span: "day" }, NOW, BERLIN)).toEqual({ since: "2026-12-26T11:00:00.000Z" });
    expect(queryOf({ q: "", span: "week" }, NOW, BERLIN)).toEqual({ since: "2026-12-20T11:00:00.000Z" });
  });

  it("sends a night as 22:00 yesterday to 07:00 today in the reader's time zone", () => {
    expect(queryOf({ q: "", span: "night" }, NOW, BERLIN)).toEqual({ since: WINTER_SINCE, until: "2026-12-27T06:00:00.000Z" });
  });
});

describe("spanOf for a night in Europe/Berlin", () => {
  it("before 07:00 runs from 22:00 yesterday with no end, on 27 December 2026", () => {
    const span = spanOf("night", new Date("2026-12-27T05:00:00Z"), BERLIN);
    expect(span.since?.toISOString()).toBe(WINTER_SINCE);
    expect(span.until).toBeUndefined();
  });

  it("at 12:00 runs to 07:00 today, on 27 December 2026", () => {
    const span = spanOf("night", new Date("2026-12-27T11:00:00Z"), BERLIN);
    expect(span.since?.toISOString()).toBe(WINTER_SINCE);
    expect(span.until?.toISOString()).toBe("2026-12-27T06:00:00.000Z");
  });

  it("keeps 22:00 and 07:00 on the wall when the clocks go forward on 28 March 2027", () => {
    const span = spanOf("night", new Date("2027-03-28T10:00:00Z"), BERLIN);
    expect(span.since?.toISOString()).toBe("2027-03-27T21:00:00.000Z");
    expect(span.until?.toISOString()).toBe("2027-03-28T05:00:00.000Z");
  });

  it("keeps 22:00 and 07:00 on the wall when the clocks go back on 31 October 2027", () => {
    const span = spanOf("night", new Date("2027-10-31T11:00:00Z"), BERLIN);
    expect(span.since?.toISOString()).toBe("2027-10-30T20:00:00.000Z");
    expect(span.until?.toISOString()).toBe("2027-10-31T06:00:00.000Z");
  });
});

describe("latestOnly", () => {
  it("drops a late answer once a newer question has been asked", async () => {
    const latest = latestOnly<string>();
    let resolveFirst!: (value: string) => void;
    const first = new Promise<string>(resolve => {
      resolveFirst = resolve;
    });
    const firstAnswer = latest.run(() => first);
    const secondAnswer = latest.run(async () => "new");
    await expect(secondAnswer).resolves.toBe("new");
    resolveFirst("old");
    await expect(firstAnswer).resolves.toBeNull();
  });

  it("drops every question still on its way after a bump", async () => {
    const latest = latestOnly<string>();
    const answer = latest.run(async () => "old");
    latest.bump();
    await expect(answer).resolves.toBeNull();
    await expect(latest.run(async () => "new")).resolves.toBe("new");
  });
});

describe("the rendered filters", () => {
  const renderFilters = (filter: InsightsFilter, workspaces: Workspace[]) =>
    renderToStaticMarkup(createElement(InsightsFilters, { filter, t: EN.insights, workspaces }));

  it("marks the chosen chip current, and its link keeps the words", () => {
    const html = renderFilters({ q: "price", kind: "task" }, [workspace("w1", "Home"), workspace("w2", "Shop")]);
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    expect(html).toContain('href="/insights?q=price&amp;kind=task"');
    expect(html).toContain(">Tasks<");
    expect(html).toContain('href="/insights?q=price"');
  });

  it("hides the workspace choice with one workspace and none in the address", () => {
    expect(renderFilters({ q: "" }, [workspace("w1", "Home")])).not.toContain('id="insights-workspace"');
    expect(renderFilters({ q: "", workspace: "w1" }, [workspace("w1", "Home")])).toContain('id="insights-workspace"');
  });

  it("lists the workspaces by name with two of them", () => {
    const html = renderFilters({ q: "" }, [workspace("w1", "Home"), workspace("w2", "Shop")]);
    expect(html).toContain(">Home<");
    expect(html).toContain(">Shop<");
    expect(html).toContain(EN.insights.allWorkspaces);
  });
});

describe("heardText", () => {
  const t = EN.insights;

  it("says nothing before anything changed", () => {
    expect(heardText(t, null, null)).toBe("");
  });

  it("says the count after a filter change, also when nothing matches or there is more", () => {
    expect(heardText(t, { count: 0, more: false, at: 1 }, null)).toBe("0 shown.");
    expect(heardText(t, { count: 50, more: true, at: 1 }, null)).toBe("More than 50 shown.");
  });

  it("says the newer of a filter change and Show more", () => {
    const added = { count: 7, firstId: "m1", at: 2 };
    expect(heardText(t, { count: 50, more: true, at: 1 }, added)).toBe(t.added.replace("{n}", "7"));
    expect(heardText(t, { count: 3, more: false, at: 3 }, added)).toBe("3 shown.");
  });
});

describe("askPage with a filter", () => {
  it("sends the query beside limit and after", async () => {
    const { askPage } = await import("@/app/insights/insights");
    const asked = hub([200, { items: [], next: null }]);
    await expect(askPage({ words: "a b & c", kind: "task" }, "cursor 1")).resolves.toEqual({ status: "ready", items: [], next: null });
    expect(asked.map(a => a[1])).toEqual(["/api/v1/search?words=a+b+%26+c&kind=task&limit=50&after=cursor+1"]);
  });
});
