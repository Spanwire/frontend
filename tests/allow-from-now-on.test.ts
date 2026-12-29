// "Allow from now on" on a permission prompt (#622, Spanwire ADR 0131): the prompt over ACP is joined to the rule in the session's state, the
// button shows the rule's words in full, and answering sends the prompt's allow_once option with `remember` to the hub.
import type { RequestPermissionRequest } from "@agentclientprotocol/sdk";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NeedsYou } from "@/app/sessions/[station]/[session]/NeedsYou";
import { rememberOf } from "@/app/sessions/[station]/[session]/remember";
import { SESSION_SOURCE, hubSession, type SessionSource } from "@/app/sessions/[station]/[session]/session-source";
import type { Asking } from "@/app/sessions/[station]/[session]/use-session-thread";
import type { OpenRequest } from "@/client/types";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

const PROMPT = {
  sessionId: "s",
  toolCall: { toolCallId: "t1", title: "npx eslint app" },
  options: [
    { optionId: "allow", name: "Allow", kind: "allow_once" },
    { optionId: "deny", name: "Deny", kind: "reject_once" },
  ],
} as RequestPermissionRequest;
const stateOf = (extra: Partial<OpenRequest> = {}): OpenRequest[] => [
  {
    id: 41,
    kind: "permission",
    title: "npx eslint app",
    at: "2026-12-29T10:00:00Z",
    toolCall: { toolCallId: "t1" },
    rule: "npx eslint",
    ...extra,
  } as OpenRequest,
];
const asking = (sending: string | null = null): Asking[] => [{ request: PROMPT, answer: () => undefined, sending }];
const SOURCE = { answer: vi.fn() } as unknown as SessionSource;

const draw = (requests: OpenRequest[], lang: "en" | "de" = "en", sending: string | null = null) =>
  renderToStaticMarkup(
    createElement(
      SESSION_SOURCE.Provider,
      { value: SOURCE },
      createElement(NeedsYou, { asking: asking(sending), questions: requests, taken: [], onAnswered: () => undefined, t: copyFor(lang).session }),
    ),
  );
const text = (html: string) => html.replace(/<[^>]+>/g, "");

describe("joining the ACP prompt to its rule", () => {
  it("finds the rule of the request with the prompt's tool call, and the prompt's allow_once option", () => {
    expect(rememberOf(PROMPT, stateOf())).toEqual({ request: "41", option: "allow", rule: "npx eslint" });
  });

  it("finds nothing without a rule, for an answered request, another tool call, or when allow_once isn't one option", () => {
    expect(rememberOf(PROMPT, stateOf({ rule: undefined }))).toBeNull();
    expect(rememberOf(PROMPT, stateOf({ answeredBy: "bea" }))).toBeNull();
    expect(rememberOf(PROMPT, stateOf({ toolCall: { toolCallId: "t2" } }))).toBeNull();
    expect(rememberOf(PROMPT, [])).toBeNull();
    const twice = { ...PROMPT, options: [...PROMPT.options, { optionId: "again", name: "Again", kind: "allow_once" }] } as RequestPermissionRequest;
    expect(rememberOf(twice, stateOf())).toBeNull();
  });
});

describe("the prompt with a rule", () => {
  it("offers one more button with the rule's words in full, and says what it holds, shown once", () => {
    const html = draw(stateOf());
    expect(text(html.match(/<button[^>]*data-testid="allow-from-now-on".*?<\/button>/)![0])).toBe("Allow npx eslint from now on");
    expect(html).toContain("<code");
    expect(text(html)).toContain("every folder of every station you direct");
    expect(html.match(/data-testid="request"/g)).toHaveLength(1);
  });

  it("is in German too", () => {
    expect(text(draw(stateOf(), "de").match(/<button[^>]*data-testid="allow-from-now-on".*?<\/button>/)![0])).toBe("npx eslint ab jetzt erlauben");
  });

  it("is today's prompt without a rule", () => {
    const html = draw(stateOf({ rule: undefined }));
    expect(html).not.toContain("allow-from-now-on");
    expect(html).not.toContain("rule-hint");
    expect(html.match(/<button/g)).toHaveLength(2);
  });

  it("is disabled with the other buttons while an option is sent", () => {
    const b = draw(stateOf(), "en", "deny").match(/<button[^>]*>/g)!;
    expect(b).toHaveLength(3);
    expect(b.every(x => /\sdisabled=""/.test(x))).toBe(true);
  });

  it("offers nothing where the session has no source to answer through", () => {
    const html = renderToStaticMarkup(
      createElement(NeedsYou, { asking: asking(), questions: stateOf(), taken: [], onAnswered: () => undefined, t: copyFor("en").session }),
    );
    expect(html).not.toContain("allow-from-now-on");
  });
});

describe("answering with remember", () => {
  it("sends the request, the allow_once option and remember to the hub's answer", async () => {
    const asked = hub([200, {}]);
    const r = await hubSession({ station: "st", session: "se" }).answer({ request: "41", option: "allow", remember: true });
    expect(r.ok).toBe(true);
    expect(asked).toEqual([["POST", "/api/v1/sessions/se/answer", { station: "st", request: "41", option: "allow", remember: true }]]);
    vi.unstubAllGlobals();
  });

  it("says the hub's refusal, as when another answer came first", async () => {
    hub([409, { error: "already answered", code: "conflict" }]);
    const r = await hubSession({ station: "st", session: "se" }).answer({ request: "41", option: "allow", remember: true });
    expect(r).toEqual({ ok: false, error: "Not possible right now. (already answered)" });
    vi.unstubAllGlobals();
  });
});
