// Adding a GitHub issue from the Tasks page (WEB #149): the feeds gate, reading every feeding repository when the dialog opens, and
// what the dialog shows, filters and puts on the board.
import { createElement, type ReactNode } from "react";
import type { useEffect } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyFor } from "@/components/copy";
import { narrowIssues, useAddFromGithub, type AddFromGithubState, type IssueListing } from "@/components/github/useAddFromGithub";
import { hub } from "./fake-hub";

const SAY = vi.fn();

vi.mock("react", async original => ({ ...(await original<{ useEffect: typeof useEffect }>()), useEffect: (effect: () => unknown) => void effect() }));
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
const ISSUES_URL = "/api/v1/plugins/github/issues";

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
  it("reads the connection and the workspace's feeds, then reads every feeding repository on opening", async () => {
    const asked = hub(
      [200, { connections: [CONNECTION] }],
      [400, {}],
      [200, { workspace: "w1", places: [APP, WEB] }],
      [200, { issues: [ISSUE_APP], next: null }],
      [200, { issues: [ISSUE_WEB], next: null }],
    );
    const state = mount();
    await vi.waitFor(() => expect(asked).toHaveLength(3));
    state.openDialog();
    await vi.waitFor(() => expect(asked).toHaveLength(5));
    expect(asked.slice(3).map(a => a[1])).toEqual([`${ISSUES_URL}?place=acme%2Fapp&workspace=w1`, `${ISSUES_URL}?place=acme%2Fweb&workspace=w1`]);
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
});

const LISTINGS: IssueListing[] = [
  { place: APP, issues: [ISSUE_APP], reading: false, refusal: null },
  { place: WEB, issues: [ISSUE_WEB], reading: false, refusal: null },
];

const noop = () => {};

function show(state: Partial<AddFromGithubState>, lang: "en" | "de" = "en") {
  const all: AddFromGithubState = {
    visible: true,
    feeds: [APP, WEB],
    open: true,
    listings: LISTINGS,
    query: "",
    repo: "",
    picked: {},
    busy: false,
    openDialog: noop,
    closeDialog: noop,
    retry: noop,
    pick: noop,
    setQuery: noop,
    setRepo: noop,
    ...state,
  };
  return renderToStaticMarkup(createElement(AddFromGithubView, { copy: copyFor(lang), state: all }));
}

describe("narrowing", () => {
  it("keeps both repositories together, then narrows by title, key and repository", () => {
    expect(narrowIssues(LISTINGS, "", "")).toEqual([
      { place: APP, issue: ISSUE_APP },
      { place: WEB, issue: ISSUE_WEB },
    ]);
    expect(narrowIssues(LISTINGS, "broken", "")).toEqual([{ place: WEB, issue: ISSUE_WEB }]);
    expect(narrowIssues(LISTINGS, "app#7", "")).toEqual([{ place: APP, issue: ISSUE_APP }]);
    expect(narrowIssues(LISTINGS, "", WEB)).toEqual([{ place: WEB, issue: ISSUE_WEB }]);
    expect(narrowIssues(LISTINGS, "broken", APP)).toEqual([]);
  });
});

describe("the dialog", () => {
  const t = copyFor("en").github.issues;

  it("renders nothing without a workspace feed", () => {
    expect(show({ visible: false })).toBe("");
    expect(show({ visible: false, feeds: [] })).toBe("");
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
  it("says who put an issue on the board, and links the task", () => {
    const html = show({ picked: { [ISSUE_WEB.key]: { posted: false, by: "ben", path: "/tasks/t1" } } });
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
    const html = show({ listings: [{ ...LISTINGS[0], refusal: { status: 409, error: "connect again" } }, LISTINGS[1]] });
    expect(html).toContain(ISSUE_WEB.key);
    expect(html).toContain("connect again");
    expect(html).toContain("Try again");
    expect(html).not.toContain(t.none);
  });

  it("says that it reads and that there is none", () => {
    expect(show({ listings: LISTINGS.map(listing => ({ ...listing, reading: true })) })).toContain(t.reading);
    expect(show({ listings: LISTINGS.map(listing => ({ ...listing, issues: [] })) })).toContain(t.none);
  });
});
