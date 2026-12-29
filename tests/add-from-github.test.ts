// Adding a GitHub issue from the Tasks page (WEB #149): the feeds gate, reading every feeding repository when the dialog opens, and
// what the dialog shows, filters and puts on the board.
import { createElement, type ReactNode } from "react";
import type { useEffect, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyFor } from "@/components/copy";
import { narrowIssues, useAddFromGithub, type AddFromGithubState, type IssueListing } from "@/components/github/useAddFromGithub";
import { hub } from "./fake-hub";

const SAY = vi.fn();
/** What each useState of a mounted hook holds now: a static render never renders again, so this is where later updates are seen. */
const CELLS: { value: unknown }[] = [];

vi.mock("react", async original => ({
  ...(await original<{ useEffect: typeof useEffect; useState: typeof useState }>()),
  useEffect: (effect: () => unknown) => void effect(),
  useState: (initial: unknown) => {
    const cell = { value: initial };
    CELLS.push(cell);
    const set = (next: unknown) => {
      cell.value = typeof next === "function" ? next(cell.value) : next;
    };
    return [initial, set];
  },
}));
vi.mock("@/components/shell/Toasts", () => ({ useToast: () => SAY }));
vi.mock("@/components/ui/dialog", () => ({
  Dialog: (p: { children: ReactNode }) => p.children,
  DialogContent: (p: { children: ReactNode }) => p.children,
  DialogHeader: (p: { children: ReactNode }) => p.children,
  DialogTitle: (p: { children: ReactNode }) => p.children,
  DialogDescription: (p: { children: ReactNode }) => p.children,
}));

const { AddFromGithubView } = await import("@/components/github/AddFromGithub");

beforeEach(() => vi.stubGlobal("window", new EventTarget()));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  CELLS.length = 0;
});

const APP = "acme/app";
const WEB = "acme/web";
const CONNECTION = {
  plugin: "github",
  connected: true,
  workspaces: ["w1"],
  places: [APP],
  feeds: [{ workspace: "w1", places: [APP, WEB] }],
};
const ISSUE_APP = { key: `${APP}#7`, title: "<img src=x>", url: `https://github.com/${APP}/issues/7`, author: "ana" };
const ISSUE_WEB = { key: `${WEB}#3`, title: "Broken link", url: `https://github.com/${WEB}/issues/3`, author: null };
const ISSUE_WEB_LATER = { key: `${WEB}#4`, title: "Slow page", url: `https://github.com/${WEB}/issues/4`, author: null };
const ISSUES_URL = "/api/v1/plugins/github/issues";
const REFUSAL = "connect again";

/** The hook as the Tasks page holds it. */
function mount(): AddFromGithubState {
  let held: AddFromGithubState | undefined;
  renderToStaticMarkup(
    createElement(() => {
      held = useAddFromGithub(copyFor("en"), "w1");
      return null;
    }),
  );
  return held!;
}

describe("opening", () => {
  it("reads the connection and the workspace's feeds, re-reads them on opening, then reads every feeding repository", async () => {
    const asked = hub(
      [200, { connections: [CONNECTION] }],
      [400, {}],
      [200, { workspace: "w1", places: [APP, WEB] }],
      [200, { connections: [CONNECTION] }],
      [400, {}],
      [200, { workspace: "w1", places: [APP, WEB] }],
      [200, { issues: [ISSUE_APP], next: null }],
      [200, { issues: [ISSUE_WEB], next: null }],
    );
    const state = mount();
    await vi.waitFor(() => expect(asked).toHaveLength(3));
    state.openDialog();
    await vi.waitFor(() => expect(asked).toHaveLength(8));
    expect(asked.slice(6).map(a => a[1])).toEqual([`${ISSUES_URL}?place=acme%2Fapp&workspace=w1`, `${ISSUES_URL}?place=acme%2Fweb&workspace=w1`]);
  });
});

/** A hub where the first repository fails once, the other needs two pages, and the second page waits for the test. */
function retryHub() {
  const asked: [string, string, unknown][] = [];
  let resolveSecondPage!: (response: Response) => void;
  const secondPage = new Promise<Response>(resolve => {
    resolveSecondPage = resolve;
  });
  let appReads = 0;
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  vi.stubGlobal("fetch", async (url: string, init: { method: string; body?: string }) => {
    asked.push([init.method, url, init.body ? JSON.parse(init.body) : undefined]);
    if (url.includes("/plugin-connections")) {
      return json(200, { connections: [CONNECTION] });
    }
    if (url.includes("/plugins/github/places")) {
      return json(200, { workspace: "w1", places: [APP, WEB] });
    }
    if (url.includes("/plugins/github/issues") && !url.includes("place=")) {
      return json(400, {});
    }
    if (url.includes(`place=${encodeURIComponent(APP)}`)) {
      return appReads++ === 0 ? json(409, { error: REFUSAL }) : json(200, { issues: [ISSUE_APP], next: null });
    }
    if (url.includes("after=3")) {
      return json(200, { issues: [ISSUE_WEB_LATER], next: null });
    }
    return url.includes("after=2") ? secondPage : json(200, { issues: [ISSUE_WEB], next: "2" });
  });
  return { asked, resolveSecondPage: (body: unknown) => resolveSecondPage(json(200, body)) };
}

describe("retrying", () => {
  it("retrying one repository does not cancel another still reading", async () => {
    const { asked, resolveSecondPage } = retryHub();
    const state = mount();
    await vi.waitFor(() => expect(asked).toHaveLength(3));
    state.openDialog();
    // The second page of the other repository is asked for before the retry, so the retry is the last call.
    await vi.waitFor(() => expect(asked).toHaveLength(9));
    state.retry(APP);
    await vi.waitFor(() => expect(asked).toHaveLength(10));
    expect(asked[9][1]).toContain(`place=${encodeURIComponent(APP)}`);
    resolveSecondPage({ issues: [], next: "3" });
    await vi.waitFor(() => expect(asked).toHaveLength(11));
    expect(asked[10][1]).toContain(`place=${encodeURIComponent(WEB)}&workspace=w1&after=3`);
    const listed = () => CELLS.flatMap(cell => (Array.isArray(cell.value) ? (cell.value as IssueListing[]) : [])).find(l => l.place === WEB);
    await vi.waitFor(() => expect(listed()).toEqual({ place: WEB, issues: [ISSUE_WEB, ISSUE_WEB_LATER], reading: false, refusal: null }));
  });
});

describe("the gate", () => {
  it("reads nothing for a person who is not connected", async () => {
    const asked = hub([200, { connections: [{ ...CONNECTION, connected: false }] }], [400, {}]);
    mount();
    await vi.waitFor(() => expect(asked).toHaveLength(2));
    expect(asked.map(a => a[1])).not.toContain("/api/v1/workspaces/w1/plugins/github/places");
  });
});

describe("picking", () => {
  it("picks an issue with its own repository", async () => {
    const gate = hub([200, { connections: [] }], [400, {}]);
    const state = mount();
    await vi.waitFor(() => expect(gate).toHaveLength(2));
    const asked = hub([200, { posted: true, by: "me", task: { path: "/tasks/t1" } }]);
    state.pick(WEB, ISSUE_WEB.key);
    await vi.waitFor(() => expect(asked).toEqual([["POST", "/api/v1/plugins/github/issues/pick", { workspace: "w1", place: WEB, issue: ISSUE_WEB.key }]]));
  });

  it("says a failed pick as a toast", async () => {
    const gate = hub([200, { connections: [] }], [400, {}]);
    const state = mount();
    await vi.waitFor(() => expect(gate).toHaveLength(2));
    hub([403, { error: "receive-only" }]);
    state.pick(WEB, ISSUE_WEB.key);
    await vi.waitFor(() => expect(SAY).toHaveBeenCalledWith(false, expect.stringContaining("receive-only")));
  });
});

const LISTINGS: IssueListing[] = [
  { place: APP, issues: [ISSUE_APP], reading: false, refusal: null },
  { place: WEB, issues: [ISSUE_WEB], reading: false, refusal: null },
];

const noop = () => {};

/** The view with the two-repository listings, changed as the test gives. */
function show(state: Partial<AddFromGithubState>, lang: "en" | "de" = "en") {
  const all: AddFromGithubState = {
    visible: true,
    feeds: [APP, WEB],
    open: true,
    listings: LISTINGS,
    query: "",
    repo: "",
    agent: "automatic",
    picked: {},
    busy: false,
    openDialog: noop,
    closeDialog: noop,
    retry: noop,
    pick: noop,
    setQuery: noop,
    setRepo: noop,
    setAgent: noop,
    ...state,
  };
  return renderToStaticMarkup(createElement(AddFromGithubView, { copy: copyFor(lang), state: all }));
}

describe("narrowing", () => {
  it("keeps both repositories together, then narrows by title and key", () => {
    expect(narrowIssues(LISTINGS, "")).toEqual([
      { place: APP, issue: ISSUE_APP },
      { place: WEB, issue: ISSUE_WEB },
    ]);
    expect(narrowIssues(LISTINGS, "broken")).toEqual([{ place: WEB, issue: ISSUE_WEB }]);
    expect(narrowIssues(LISTINGS, "app#7")).toEqual([{ place: APP, issue: ISSUE_APP }]);
    expect(narrowIssues(LISTINGS, "no such issue")).toEqual([]);
  });
});

describe("the dialog", () => {
  const t = copyFor("en").github.issues;

  it("renders nothing without a workspace feed", () => {
    expect(show({ visible: false })).toBe("");
    expect(show({ visible: false, feeds: [] })).toBe("");
    expect(show({ feeds: [] })).toBe("");
  });

  it("lists the issues of two repositories together, as plain text, with the filter and the repository choice", () => {
    const html = show({});
    expect(html).toContain("Add from GitHub");
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).toContain(`href="${ISSUE_APP.url}"`);
    expect(html).toContain(`${ISSUE_APP.key} · by ana`);
    expect(html).toContain(ISSUE_WEB.key);
    expect(html).toContain(`aria-label="Put ${ISSUE_APP.key} on the board"`);
    expect(html).toContain("All repositories");
    expect(html).toContain("Title or issue key…");
  });

  it("narrows what it lists by the filter and by the repository", () => {
    expect(show({ query: "broken" })).not.toContain(ISSUE_APP.key);
    expect(show({ query: "broken" })).toContain(ISSUE_WEB.key);
    expect(show({ repo: APP })).toContain(ISSUE_APP.key);
    expect(show({ repo: APP })).not.toContain(ISSUE_WEB.key);
    expect(show({ query: "no such issue" })).toContain(t.noMatch);
  });
});

describe("the dialog's picked issues", () => {
  it("says it is on the board when this put it there, and links the task", () => {
    const html = show({ picked: { [ISSUE_APP.key]: { posted: true, by: "me", path: "/tasks/t2", moveToClaude: false } } });
    expect(html).toContain("It is on the board.");
    expect(html).toContain('href="/tasks/t2"');
    expect(html).not.toContain(`aria-label="Put ${ISSUE_APP.key} on the board"`);
  });

  it("says who put an issue on the board, and links the task", () => {
    const html = show({ picked: { [ISSUE_WEB.key]: { posted: false, by: "ben", path: "/tasks/t1", moveToClaude: false } } });
    expect(html).toContain("ben put it on the board already.");
    expect(html).toContain('href="/tasks/t1"');
    expect(html).not.toContain(`aria-label="Put ${ISSUE_WEB.key} on the board"`);
  });
});

describe("the dialog in German", () => {
  it("is in German", () => {
    const html = show({}, "de");
    expect(html).toContain("Von GitHub hinzufügen");
    expect(html).toContain("Alle Repositorys");
    expect(html).toContain("Auf das Board");
  });
});

describe("the dialog's states", () => {
  const t = copyFor("en").github.issues;

  it("keeps the other repository's issues when one fails, with its error and a retry", () => {
    const html = show({ listings: [{ ...LISTINGS[0], refusal: { status: 409, error: REFUSAL } }, LISTINGS[1]] });
    expect(html).toContain(ISSUE_WEB.key);
    expect(html).toContain(REFUSAL);
    expect(html).toContain("Try again");
    expect(html).toContain(`aria-label="Try again for ${APP}"`);
    expect(html).toContain(`aria-label="Put ${ISSUE_APP.key} on the board"`);
  });

  it("says that it reads and that there is none", () => {
    expect(show({ listings: LISTINGS.map(listing => ({ ...listing, reading: true })) })).toContain(t.reading);
    expect(show({ listings: LISTINGS.map(listing => ({ ...listing, issues: [] })) })).toContain(t.none);
  });

  it("says there is no open issue in a chosen repository with none, not that the filter matched nothing", () => {
    const html = show({
      repo: WEB,
      listings: [
        { ...LISTINGS[0], issues: [] },
        { ...LISTINGS[1], issues: [] },
      ],
    });
    expect(html).toContain(t.none);
    expect(html).not.toContain(t.noMatch);
  });
});

describe("who does the task", () => {
  it("offers the choice in the dialog, automatic first, and says a task already there can move to Claude Code", () => {
    const html = show({ agent: "claude-code" });
    expect(html).toContain('value="automatic"');
    expect(html).toContain("Automatic (local model first)");
    expect(html).toContain('value="claude-code" selected="">Claude Code</option>');
    const moved = show({ picked: { [ISSUE_WEB.key]: { posted: false, by: "ben", path: "/tasks/t1", moveToClaude: true } } });
    expect(moved).toContain("This issue already has a task. Open it to move it to Claude Code.");
    expect(moved).not.toContain("ben put it on the board already.");
  });

  it("offers the choice in German", () => {
    const html = show({}, "de");
    expect(html).toContain("Wer es macht");
    expect(html).toContain("Automatisch (lokales Modell zuerst)");
  });
});
