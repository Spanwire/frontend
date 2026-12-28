// Picking an issue on the GitHub card (#95): what it reads and asks of the hub, at a hub with and without picking, and what it shows.
import { createElement } from "react";
import type { useEffect } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubRead } from "@/app/account/github";
import { offersIssues, pickIssue, readIssues } from "@/app/account/github-issues";
import { pickedKey, useGithubIssues, type GithubIssuesState, type Listing } from "@/app/account/useGithubIssues";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

const SAY = vi.fn();

vi.mock("react", async original => ({ ...(await original<{ useEffect: typeof useEffect }>()), useEffect: (effect: () => unknown) => void effect() }));
vi.mock("@/components/shell/Toasts", () => ({ useToast: () => SAY }));

const { GithubIssues, GithubIssuesView } = await import("@/app/account/GithubIssues");

beforeEach(() => vi.stubGlobal("window", new EventTarget()));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const ISSUE = { key: "acme/app#7", title: "<img src=x>", url: "https://github.com/acme/app/issues/7", author: "ana" };
const ISSUES = "/api/v1/plugins/github/issues";
const REPO = "acme/app";
const AGAIN = "connect again";
const PICK = "/api/v1/plugins/github/issues/pick";

describe("whether the hub offers picking", () => {
  it("does when it asks for the place, and doesn't when it has no such operation", async () => {
    const asked = hub([400, { error: "place" }], [404, { error: "not found" }]);
    expect(await offersIssues()).toBe(true);
    expect(await offersIssues()).toBe(false);
    expect(asked[0]).toEqual(["GET", ISSUES, undefined]);
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
    expect(await offersIssues()).toBe(false);
  });
});

describe("the open issues of a repository", () => {
  it("are read page by page until there is no next one, also past an empty page", async () => {
    const asked = hub([200, { issues: [], next: "2" }], [200, { issues: [ISSUE], next: null }]);
    const found = vi.fn();
    expect(await readIssues(REPO, found, () => true)).toEqual({ ok: true });
    expect(found.mock.calls).toEqual([[[]], [[ISSUE]]]);
    expect(asked.map(a => a[1])).toEqual([`${ISSUES}?place=acme%2Fapp`, `${ISSUES}?place=acme%2Fapp&after=2`]);
  });

  it("are read no further once nobody wants them", async () => {
    const asked = hub([200, { issues: [ISSUE], next: "2" }]);
    const found = vi.fn();
    await readIssues(REPO, found, () => false);
    expect(found).not.toHaveBeenCalled();
    expect(asked).toHaveLength(1);
  });

  it("stop with the hub's refusal, or without an answer", async () => {
    hub([409, { error: AGAIN }]);
    expect(await readIssues(REPO, vi.fn(), () => true)).toEqual({ ok: false, status: 409, error: AGAIN });
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 502 }));
    expect(await readIssues(REPO, vi.fn(), () => true)).toEqual({ ok: false, status: 0, error: "" });
  });
});

describe("picking an issue", () => {
  it("asks for it on the board, and says who put it there and where the task is", async () => {
    const asked = hub([200, { posted: false, by: "ben", task: { path: "/tasks/t1" } }]);
    expect(await pickIssue("w1", REPO, ISSUE.key)).toEqual({ ok: true, posted: false, by: "ben", path: "/tasks/t1" });
    expect(asked).toEqual([["POST", PICK, { workspace: "w1", place: REPO, issue: ISSUE.key }]]);
  });

  it("gives the hub's refusal, or says there was no answer", async () => {
    hub([403, { error: "receive-only" }]);
    expect(await pickIssue("w1", REPO, ISSUE.key)).toEqual({ ok: false, status: 403, error: "receive-only" });
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
    expect(await pickIssue("w1", REPO, ISSUE.key)).toEqual({ ok: false, status: 0, error: "" });
  });
});

/** The hook as the card holds it; asks the hub once whether it offers picking. */
function mount(): GithubIssuesState {
  let held: GithubIssuesState | undefined;
  renderToStaticMarkup(
    createElement(() => {
      held = useGithubIssues(copyFor("en"));
      return null;
    }),
  );
  return held!;
}

describe("the hook", () => {
  it("reads the chosen repository, and nothing for no choice", async () => {
    const asked = hub([400, {}], [200, { issues: [ISSUE], next: null }]);
    const state = mount();
    state.show("");
    state.show(REPO);
    await vi.waitFor(() => expect(asked).toHaveLength(2));
  });

  it("picks nothing before a repository is chosen", () => {
    const asked = hub([400, {}]);
    mount().pick("w1", ISSUE.key);
    expect(asked).toHaveLength(1);
  });
});

const READ: GithubRead = {
  connected: true,
  workspaces: ["w1"],
  places: [REPO],
  setup: null,
  choices: [
    { id: "w1", name: "Studio" },
    { id: "w2", name: "Elsewhere" },
  ],
};
const LISTING: Listing = { place: REPO, issues: [ISSUE], reading: false, refusal: null };
const noop = () => {};

function show(state: Partial<GithubIssuesState>, read: GithubRead = READ, lang: "en" | "de" = "en") {
  const all: GithubIssuesState = { offered: true, listing: null, picked: {}, busy: false, show: noop, pick: noop, ...state };
  return renderToStaticMarkup(createElement(GithubIssuesView, { copy: copyFor(lang), read, state: all }));
}

describe("picking on the card", () => {
  const t = copyFor("en").github.issues;

  it("shows nothing at a hub without it, or before a repository and a workspace are saved", () => {
    expect(show({ offered: false })).toBe("");
    expect(show({}, { ...READ, places: [] })).toBe("");
    expect(show({}, { ...READ, workspaces: [] })).toBe("");
    expect(show({}, { ...READ, choices: null })).toBe("");
  });

  it("says who will see an issue, and offers the saved repositories and workspaces", () => {
    const html = show({});
    expect(html).toContain("see the issue&#x27;s title and text");
    expect(html).toContain(REPO);
    expect(html).toContain("Studio");
    expect(html).not.toContain("Elsewhere");
    expect(show({}, READ, "de")).toContain("sehen Titel und Text");
  });

  it("lists the issues with their titles as plain text, linked, and the button", () => {
    const html = show({ listing: LISTING });
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).toContain(`href="${ISSUE.url}"`);
    expect(html).toContain("acme/app#7 · by ana");
    expect(html).toContain('aria-label="Put acme/app#7 on the board"');
  });

  it("says who put an issue on the board, and links the task", () => {
    const on = (posted: boolean, by: string | null) => show({ listing: LISTING, picked: { [pickedKey("w1", ISSUE.key)]: { posted, by, path: "/tasks/t1" } } });
    expect(on(true, "me")).toContain(t.added);
    expect(on(false, "ben")).toContain("ben put it on the board already.");
    expect(on(false, null)).toContain(t.already);
    expect(on(false, null)).toContain('href="/tasks/t1"');
    expect(on(false, null)).not.toContain(t.add + "<");
  });

  it("says that it reads, that there is none, and why it stopped", () => {
    expect(show({ listing: { ...LISTING, issues: [], reading: true } })).toContain(t.reading);
    expect(show({ listing: { ...LISTING, issues: [] } })).toContain(t.none);
    const html = show({ listing: { ...LISTING, issues: [], refusal: { status: 409, error: AGAIN } } });
    expect(html).toContain(AGAIN);
    expect(html).not.toContain(t.none);
  });
});

describe("the part of the card that reads for itself", () => {
  it("asks whether the hub offers picking, and shows nothing until it says so", () => {
    const asked = hub([400, {}]);
    expect(renderToStaticMarkup(createElement(GithubIssues, { lang: "en", read: READ }))).toBe("");
    expect(asked).toEqual([["GET", ISSUES, undefined]]);
  });
});
