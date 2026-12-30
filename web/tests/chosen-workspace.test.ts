// The workspace chosen once, in the side bar (WEB #121): which page shows which workspace, the addresses a choice leads to, and
// the remembered choice when storage refuses it. Fake data, made up.
import { afterEach, describe, expect, it, vi } from "vitest";
import { chosenName, chosenOf, hrefFor, readRememberedChoice, rememberChoice, remembers } from "@/components/shell/chosen-workspace";

const W1 = "w1";
const IDS = [W1, "w2"];
const INSIGHTS = "/insights";
const TASKS = "/tasks";
const AGENTS = "/agents";
const WORKSPACES = "/workspaces";
const OVERVIEW_W1 = "/?workspace=w1";

/** A choice as `chosenOf` takes it, with the remembered choice and known ids as given. */
const pick = (over: Partial<Parameters<typeof chosenOf>[0]> = {}) => chosenOf({ path: "/", param: null, remembered: null, ids: IDS, ...over });

describe("chosenOf", () => {
  it("takes the address on the overview, Insights and Tasks, and none when the address names none", () => {
    expect(pick({ path: "/", param: W1 })).toBe(W1);
    expect(pick({ path: INSIGHTS, param: "w2" })).toBe("w2");
    expect(pick({ path: TASKS, param: W1 })).toBe(W1);
    expect(pick({ path: INSIGHTS })).toBeNull();
    expect(pick({ path: TASKS })).toBeNull();
    expect(pick({ path: "/tasks/t1", param: null, remembered: "w2" })).toBe("w2");
  });

  it("uses the remembered choice on the overview without an address, and on every other page", () => {
    expect(pick({ path: "/", remembered: "w2" })).toBe("w2");
    expect(pick({ path: AGENTS, remembered: W1 })).toBe(W1);
    expect(pick({ path: "/sessions", remembered: "all" })).toBeNull();
    expect(pick({ path: AGENTS })).toBeNull();
  });

  it("names the first workspace on the overview while nothing is remembered, as that is what it shows", () => {
    expect(pick()).toBe(W1);
    expect(pick({ ids: null })).toBeNull();
    expect(pick({ remembered: "all" })).toBeNull();
  });

  it("takes a settings page's workspace, and all workspaces on the workspaces page", () => {
    expect(pick({ path: "/workspaces/w2/settings" })).toBe("w2");
    expect(pick({ path: WORKSPACES, param: W1, remembered: W1 })).toBeNull();
  });

  it("gives all workspaces for an unknown id, and keeps an id while the ids are unknown", () => {
    expect(pick({ param: "nope" })).toBeNull();
    expect(pick({ path: INSIGHTS, param: "nope" })).toBeNull();
    expect(pick({ path: "/workspaces/nope/settings" })).toBeNull();
    expect(pick({ path: AGENTS, remembered: "nope" })).toBeNull();
    expect(pick({ param: "w9", ids: null })).toBe("w9");
    expect(pick({ path: AGENTS, remembered: "w9", ids: null })).toBe("w9");
    expect(pick({ path: "/workspaces/w9/settings", ids: null })).toBe("w9");
  });
});

describe("hrefFor", () => {
  it("stays on the same kind of page for a workspace, dropping every other address part", () => {
    expect(hrefFor(INSIGHTS, W1)).toBe("/insights?workspace=w1");
    expect(hrefFor(TASKS, W1)).toBe("/tasks?workspace=w1");
    expect(hrefFor("/tasks/t1", W1)).toBe("/tasks?workspace=w1");
    expect(hrefFor("/", W1)).toBe(OVERVIEW_W1);
    expect(hrefFor(AGENTS, W1)).toBe(OVERVIEW_W1);
    expect(hrefFor("/workspaces/w1/settings", W1)).toBe(OVERVIEW_W1);
  });

  it("leads to all workspaces by kind: Insights and Tasks stay, everything else lists workspaces", () => {
    expect(hrefFor(INSIGHTS, null)).toBe("/insights");
    expect(hrefFor(TASKS, null)).toBe("/tasks");
    expect(hrefFor("/tasks/t1", null)).toBe("/tasks");
    expect(hrefFor("/", null)).toBe(WORKSPACES);
    expect(hrefFor(AGENTS, null)).toBe(WORKSPACES);
  });
});

describe("the remembered choice", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("stores a workspace id, or all, and reads it back", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    rememberChoice("w2");
    expect(readRememberedChoice()).toBe("w2");
    rememberChoice(null);
    expect(readRememberedChoice()).toBe("all");
  });

  it("keeps going when storage refuses, as in a private window", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("refused");
      },
      setItem: () => {
        throw new Error("refused");
      },
    });
    expect(() => rememberChoice(W1)).not.toThrow();
    expect(() => rememberChoice(null)).not.toThrow();
    expect(readRememberedChoice()).toBeNull();
  });
});

describe("what is remembered", () => {
  it("leaves the remembered choice alone on a page without a workspace in its address, and on the workspace list", () => {
    expect(remembers("/", null)).toBe(false);
    expect(remembers("/", "w1")).toBe(true);
    expect(remembers("/insights", null)).toBe(false);
    expect(remembers("/tasks", null)).toBe(false);
    expect(remembers("/tasks", "w1")).toBe(true);
    expect(remembers("/workspaces", null)).toBe(false);
    expect(remembers("/workspaces/w1/settings", null)).toBe(true);
    expect(remembers("/agents", null)).toBe(false);
  });

  it("names the chosen workspace, else all of them", () => {
    const list = [{ id: "w1", name: "Garden" }] as Parameters<typeof chosenName>[0];
    expect(chosenName(list, "w1", "All")).toBe("Garden");
    expect(chosenName(list, null, "All")).toBe("All");
    expect(chosenName(undefined, "w1", "All")).toBe("All");
  });
});
