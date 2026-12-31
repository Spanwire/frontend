// The account's Claude token (Spanwire #721): its state is read, a token goes to the hub once and is never read back, and a hub that
// keeps none shows no card.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClaudeTokenCard } from "@/app/account/ClaudeTokenCard";
import { readClaudeToken, saveClaudeToken } from "@/app/account/useClaudeToken";
import { hub } from "./fake-hub";

afterEach(() => vi.unstubAllGlobals());

const KEPT = { available: true, since: "2026-12-31T10:00:00.000Z" };
const PATH = "/api/v1/me/claude-token";

describe("the Claude token", () => {
  it("reads whether one is kept, and nothing when the hub can't say", async () => {
    const asked = hub([200, KEPT]);
    expect(await readClaudeToken()).toEqual(KEPT);
    expect(asked).toEqual([["GET", PATH, undefined]]);
    hub([404, { error: "not found", code: "not_found" }]);
    expect(await readClaudeToken()).toBeNull();
  });

  it("saves and removes it", async () => {
    let asked = hub([200, KEPT]);
    expect(await saveClaudeToken("sk-ant-oat01-x")).toMatchObject({ ok: true, value: KEPT });
    expect(asked).toEqual([["PUT", PATH, { token: "sk-ant-oat01-x" }]]);
    asked = hub([200, { available: true, since: null }]);
    expect(await saveClaudeToken(null)).toMatchObject({ ok: true, value: { since: null } });
    expect(asked).toEqual([["DELETE", PATH, undefined]]);
  });

  it("shows no card before the hub has said it keeps tokens", () => {
    expect(renderToStaticMarkup(createElement(ClaudeTokenCard, { lang: "en" }))).toBe("");
  });
});
