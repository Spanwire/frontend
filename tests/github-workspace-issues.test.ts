// Adding an issue from the Tasks page (#95, WEB #149): what it reads and asks of the hub, at a hub with and without picking.
import { afterEach, describe, expect, it, vi } from "vitest";
import { offersIssues, pickIssue, readIssues } from "@/components/github/github-issues";
import { hub } from "./fake-hub";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const ISSUE = { key: "acme/app#7", title: "<img src=x>", url: "https://github.com/acme/app/issues/7", author: "ana" };
const ISSUES = "/api/v1/plugins/github/issues";
const REPO = "acme/app";
const AGAIN = "connect again";
const PICK = "/api/v1/plugins/github/issues/pick";
const CLAUDE = "claude-code";

describe("whether the hub offers picking", () => {
  it("does when it asks for the place, and doesn't when it has no such operation", async () => {
    const asked = hub([400, { error: "place" }], [404, { error: "not found" }]);
    expect(await offersIssues()).toBe(true);
    expect(await offersIssues()).toBe(false);
    expect(asked[0]).toEqual(["GET", ISSUES, undefined]);
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
    expect(await offersIssues()).toBe(true);
  });
});

describe("the open issues of a repository", () => {
  it("are read page by page until there is no next one, also past an empty page", async () => {
    const asked = hub([200, { issues: [], next: "2" }], [200, { issues: [ISSUE], next: null }]);
    const found = vi.fn();
    expect(await readIssues("w1", REPO, found, () => true)).toEqual({ ok: true });
    expect(found.mock.calls).toEqual([[[]], [[ISSUE]]]);
    expect(asked.map(a => a[1])).toEqual([`${ISSUES}?place=acme%2Fapp&workspace=w1`, `${ISSUES}?place=acme%2Fapp&workspace=w1&after=2`]);
  });

  it("are read no further once nobody wants them", async () => {
    const asked = hub([200, { issues: [ISSUE], next: "2" }]);
    const found = vi.fn();
    await readIssues("w1", REPO, found, () => false);
    expect(found).not.toHaveBeenCalled();
    expect(asked).toHaveLength(1);
  });

  it("stop with the hub's refusal, or without an answer", async () => {
    hub([409, { error: AGAIN }]);
    expect(await readIssues("w1", REPO, vi.fn(), () => true)).toEqual({ ok: false, status: 409, error: AGAIN });
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 502 }));
    expect(await readIssues("w1", REPO, vi.fn(), () => true)).toEqual({ ok: false, status: 0, error: "" });
  });
});

describe("picking an issue", () => {
  it("asks for it on the board, and says who put it there and where the task is", async () => {
    const asked = hub([200, { posted: false, by: "ben", task: { path: "/tasks/t1", state: "open", needs: { coding_agent: null } } }]);
    expect(await pickIssue("w1", REPO, ISSUE.key)).toEqual({ ok: true, posted: false, by: "ben", path: "/tasks/t1", moveToClaude: false });
    expect(asked).toEqual([["POST", PICK, { workspace: "w1", place: REPO, issue: ISSUE.key }]]);
  });

  it("asks without a coding agent for automatic, and with claude-code for Claude Code", async () => {
    const open = { path: "/tasks/t1", state: "open", needs: { coding_agent: null } };
    const asked = hub([200, { posted: true, by: "me", task: open }], [200, { posted: true, by: "me", task: open }]);
    await pickIssue("w1", REPO, ISSUE.key);
    await pickIssue("w1", REPO, ISSUE.key, CLAUDE);
    expect(asked.map(a => a[2])).toEqual([
      { workspace: "w1", place: REPO, issue: ISSUE.key },
      { workspace: "w1", place: REPO, issue: ISSUE.key, coding_agent: CLAUDE },
    ]);
  });

  it("says a task already there can move to Claude Code only when Claude Code was asked for and the task is open or claimed", async () => {
    const answer = (state: string, posted = false, needed: string | null = null): [number, unknown] => [
      200,
      { posted, by: posted ? "me" : "ben", task: { path: "/tasks/t1", state, needs: { coding_agent: needed } } },
    ];
    hub(answer("open"), answer("claimed"), answer("done"), answer("open"), answer("open", true), answer("open", false, CLAUDE));
    const moves = [];
    for (const agent of [CLAUDE, CLAUDE, CLAUDE, undefined, CLAUDE, CLAUDE] as const) {
      moves.push(await pickIssue("w1", REPO, ISSUE.key, agent));
    }
    expect(moves.map(m => (m.ok ? m.moveToClaude : null))).toEqual([true, true, false, false, false, false]);
  });

  it("gives the hub's refusal, or says there was no answer", async () => {
    hub([403, { error: "receive-only" }]);
    expect(await pickIssue("w1", REPO, ISSUE.key)).toEqual({ ok: false, status: 403, error: "receive-only" });
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
    expect(await pickIssue("w1", REPO, ISSUE.key)).toEqual({ ok: false, status: 0, error: "" });
  });
});
