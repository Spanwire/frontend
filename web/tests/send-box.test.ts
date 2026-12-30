// The send box's logic (#124, part of WEB #119): "To" empty makes the send a task and a chosen agent a message; with "All workspaces"
// nothing goes without a workspace chosen; a refusal keeps what was written and shows the hub's reason.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Chat, Reachable } from "@/client/types";
import { copyFor } from "@/components/copy";
import { SendBox } from "@/app/tasks/SendBox";
import { afterSend, canSend, deliver, directoryOf, partyFor, postInto, sendKind, sendName, sendNote } from "@/app/tasks/send";
import { hub } from "./fake-hub";

const EN = copyFor("en").tasks;
/** The text the box is filled with in the tests. */
const FIX = "Fix the link";
/** The key of the agent "To" names in the tests. */
const TO = "builder@sela";

afterEach(() => vi.unstubAllGlobals());

/** An agent in the chat's directory, listed in these workspaces. */
function reachable(agent: string, person: string, workspaces: { id: string; name: string }[] = [{ id: "w1", name: "Home" }]): Reachable {
  return { agent, person, kind: "agent", idle: false, workspaces };
}

/** A chat as the live stream gives it, with these in its directory. */
function chat(directory: Reachable[]): Chat {
  return { you: "me", conversations: [], directory, workspaceIds: directory.flatMap(d => d.workspaces.map(w => w.id)) };
}

describe("what the send box will send", () => {
  it('makes an empty "To" a task and a chosen agent a message', () => {
    expect(sendKind("")).toBe("task");
    expect(sendKind(TO)).toBe("message");
  });

  it("sends nothing without a workspace where it must be chosen first (WEB #123)", () => {
    expect(canSend({ text: FIX, pending: false, workspace: "", asked: true })).toBe(false);
    expect(canSend({ text: FIX, pending: false, workspace: "w1", asked: true })).toBe(true);
    expect(canSend({ text: FIX, pending: false, workspace: "", asked: false })).toBe(true);
    expect(canSend({ text: "  ", pending: false, workspace: "w1", asked: false })).toBe(false);
    expect(canSend({ text: FIX, pending: true, workspace: "w1", asked: false })).toBe(false);
  });
});

describe("the directory and the names it gives", () => {
  it("lists the chat's agents, only those of a named workspace when one is named", () => {
    const both = chat([reachable("a", "ana"), reachable("b", "bo", [{ id: "w2", name: "Work" }])]);
    expect(directoryOf(both, undefined)).toEqual(both.directory);
    expect(directoryOf(both, "w2").map(d => d.agent)).toEqual(["b"]);
    expect(directoryOf(null, undefined)).toEqual([]);
  });

  it('finds the recipient "To" names, and none for an agent gone from the list', () => {
    const directory = [reachable("builder", "sela")];
    expect(partyFor(directory, TO)).toEqual({ agent: "builder", person: "sela" });
    expect(partyFor(directory, "nobody@sela")).toBeUndefined();
  });

  it("says which of the two it will be, naming the agent for a message", () => {
    const directory = [reachable("builder", "sela")];
    expect(sendNote("task", EN, directory, "")).toBe(EN.sendWillBeTask);
    expect(sendNote("message", EN, directory, TO)).toBe("This will be a message to builder.");
    expect(sendNote("message", EN, [], "gone@sela")).toBe("This will be a message to gone.");
  });

  it("names the workspace for the label: the fixed one, else the chosen one, else none", () => {
    const workspaces = [
      { id: "w1", name: "Home" },
      { id: "w2", name: "Work" },
    ];
    expect(sendName({ id: "w2", name: "Work" }, workspaces, "w1")).toBe("Work");
    expect(sendName(undefined, workspaces, "w1")).toBe("Home");
    expect(sendName(undefined, workspaces, "")).toBeNull();
    expect(sendName(undefined, undefined, "")).toBeNull();
  });
});

describe("what a send does", () => {
  it("posts a task with the trimmed text, the folded choices and the workspace", async () => {
    const post = vi.fn(async () => ({ ok: true as const, value: {} }));
    const r = await deliver({
      kind: "task",
      text: "  Fix the link  ",
      to: "",
      directory: [],
      station: "st1",
      agent: "qwen-code",
      workspace: "w1",
      post,
      gone: EN.sendGone,
    });
    expect(r.ok).toBe(true);
    expect(post).toHaveBeenCalledWith({ text: FIX, station: "st1", agent: "qwen-code", workspace: "w1" });
  });

  it('sends a message to the party "To" names, in the workspace when there is one', async () => {
    const asked = hub([201, { message_ids: ["m1"] }], [201, { message_ids: ["m2"] }]);
    const directory = [reachable("builder", "sela")];
    const r = await deliver({
      kind: "message",
      text: "hi",
      to: TO,
      directory,
      station: "",
      agent: "",
      workspace: "w1",
      post: async () => ({ ok: true as const, value: {} }),
      gone: EN.sendGone,
    });
    expect(r).toEqual({ ok: true, value: { sent: 1 } });
    const r2 = await deliver({
      kind: "message",
      text: "hi",
      to: TO,
      directory,
      station: "",
      agent: "",
      workspace: undefined,
      post: async () => ({ ok: true as const, value: {} }),
      gone: EN.sendGone,
    });
    expect(r2.ok).toBe(true);
    expect(asked).toEqual([
      ["POST", "/api/v1/messages", { to: "builder", text: "hi", person: "sela", workspace: "w1" }],
      ["POST", "/api/v1/messages", { to: "builder", text: "hi", person: "sela" }],
    ]);
  });

  it("sends nothing for an agent gone from the list, and says so", async () => {
    const asked = hub();
    const r = await deliver({
      kind: "message",
      text: "hi",
      to: "nobody@sela",
      directory: [],
      station: "",
      agent: "",
      workspace: "w1",
      post: async () => ({ ok: true as const, value: {} }),
      gone: EN.sendGone,
    });
    expect(r).toEqual({ ok: false, error: EN.sendGone });
    expect(asked).toEqual([]);
  });

  it("empties the field once a send worked, and keeps what was written on a refusal", () => {
    expect(afterSend({ ok: true, value: {} })).toEqual({ text: "", error: null });
    expect(afterSend({ ok: false, error: "not in a shared workspace" })).toEqual({ text: null, error: "not in a shared workspace" });
  });
});

describe("a send box away from a board (the Overview's)", () => {
  it("posts the task into the workspace it stands for, with only what was chosen", async () => {
    const asked = hub([200, { id: "t1" }]);
    const post = postInto({ id: "w1", name: "Home" });
    expect(await post({ text: FIX, station: "", agent: "" })).toEqual({ ok: true, value: { id: "t1" } });
    expect(asked).toEqual([["POST", "/api/v1/tasks", { text: FIX, workspace: "w1" }]]);
  });
});

describe("the send box on the board of every workspace (#124)", () => {
  const box = (over: { workspace?: { id: string; name: string }; workspaces?: { id: string; name: string }[] } = {}) =>
    renderToStaticMarkup(
      createElement(SendBox, {
        t: EN,
        post: async () => ({ ok: true as const, value: undefined }),
        stations: [],
        agents: [],
        disabled: false,
        ...over,
      }),
    );

  it("asks which workspace the send goes to, first and required, naming each", () => {
    const html = box({
      workspaces: [
        { id: "w1", name: "Home" },
        { id: "w2", name: "Shop" },
      ],
    });
    expect(html).toContain("Choose a workspace");
    expect(html).toContain(">Home<");
    expect(html).toContain(">Shop<");
    expect(html.match(/<select[^>]*>/g)?.some(x => x.includes("required"))).toBe(true);
    expect(html).toContain("Send something…");
  });

  it("asks nothing on a workspace's own board, where the workspace is fixed and named", () => {
    const html = box({ workspace: { id: "w1", name: "Home" } });
    expect(html).not.toContain("Choose a workspace");
    expect(html).toContain("Send something to Home…");
  });

  it('says which of the two it will be, announced, with "To" and the task\'s options folded away', () => {
    const html = box({ workspace: { id: "w1", name: "Home" } });
    expect(html).toContain("To");
    expect(html).toContain("Any free agent");
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("This will be a task.");
    expect(html).toContain("Options");
    expect(html).toContain(">Send<");
  });
});
