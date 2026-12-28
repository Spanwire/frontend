// The account's setting for how many sessions an agent's task starts at once (Spanwire #477): read from whoami, saved with the hub's
// agent-tasks operation, which answers with the number it then has (null: unlimited, #587), or refuses with a word.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { atOnceToSave, readWhoami, saveAgentTasks } from "@/app/account/account";
import { AgentTasksCard } from "@/app/account/AgentTasksCard";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

afterEach(() => vi.unstubAllGlobals());

describe("the agent-tasks setting", () => {
  it("reads who you are, with the number the hub has", async () => {
    const asked = hub([200, { handle: "marcel", agentTasksAtOnce: 3 }]);
    expect(await readWhoami()).toMatchObject({ handle: "marcel", agentTasksAtOnce: 3 });
    expect(asked).toEqual([["GET", "/api/v1/me", undefined]]);
  });

  it("saves the number and answers with what the hub then has", async () => {
    const asked = hub([200, { handle: "marcel", agentTasksAtOnce: 0 }]);
    expect(await saveAgentTasks(0)).toEqual({ ok: true, atOnce: 0 });
    expect(asked).toEqual([["PUT", "/api/v1/me/agent-tasks", { atOnce: 0 }]]);
  });

  it("says why a save the hub refused", async () => {
    hub([400, { error: "the number is out of range", code: "invalid" }]);
    expect(await saveAgentTasks(200)).toEqual({ ok: false, error: "the number is out of range" });
  });
});

describe("unlimited for agents' tasks", () => {
  it("saves unlimited as null", async () => {
    const asked = hub([200, { handle: "marcel", agentTasksAtOnce: null }]);
    expect(await saveAgentTasks(null)).toEqual({ ok: true, atOnce: null });
    expect(asked).toEqual([["PUT", "/api/v1/me/agent-tasks", { atOnce: null }]]);
  });

  it("says that a hub doesn't know unlimited yet", async () => {
    hub([400, { error: "expected a number", code: "invalid" }]);
    expect(await saveAgentTasks(null)).toEqual({ ok: false, error: "expected a number", noUnlimited: true });
  });

  it("asks to save null for unlimited, and only a whole number from 0 to 100 else", () => {
    expect(atOnceToSave(true, "")).toBeNull();
    expect(atOnceToSave(false, "0")).toBe(0);
    expect(atOnceToSave(false, "100")).toBe(100);
    expect(["", "101", "-1", "1.5"].map(v => atOnceToSave(false, v))).toEqual([undefined, undefined, undefined, undefined]);
  });
});

/** How React writes a control that is off. */
const OFF = 'disabled=""';

/** The card as it first shows with what the hub has. */
function card(atOnce: number | null | undefined, lang: "en" | "de" = "en") {
  const t = copyFor(lang);
  const words = { title: t.agentTasksAtOnce, hint: t.agentTasksAtOnceHint, unlimited: t.agentTasksUnlimited, save: t.agentTasksSave };
  const html = renderToStaticMarkup(createElement(AgentTasksCard, { t: words, agentTasks: { atOnce, busy: false, save: () => {} } }));
  return { html, field: /<input[^>]*type="number"[^>]*>/.exec(html)![0], tick: /<button[^>]*role="checkbox"[^>]*>/.exec(html)![0] };
}

describe("the agent-tasks card", () => {
  it("shows unlimited ticked and the number off", () => {
    const { html, field, tick } = card(null);
    expect(tick).toContain('aria-checked="true"');
    expect(field).toContain(OFF);
    expect(field).toContain('value=""');
    expect(html).toContain("Unlimited");
  });

  it("shows a number, with unlimited not ticked", () => {
    const { field, tick } = card(3);
    expect(tick).toContain('aria-checked="false"');
    expect(field).toContain('value="3"');
    expect(field).not.toContain(OFF);
  });

  it("can't be changed before the hub was read", () => {
    const { field, tick } = card(undefined);
    expect(tick).toContain(OFF);
    expect(field).toContain(OFF);
  });

  it("says it in German", () => {
    expect(card(null, "de").html).toContain("Unbegrenzt");
  });
});
