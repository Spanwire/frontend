// The Account page's rules card (#622, Spanwire ADR 0131): the person's rules from the hub with delete, the empty state, and the sentence on what
// a rule means, in both languages.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RulesView } from "@/app/account/RulesCard";
import { deleteRule, readRules, type PermissionRule } from "@/app/account/rules";
import type { Rules } from "@/app/account/useRules";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

afterEach(() => vi.unstubAllGlobals());

const RULES: PermissionRule[] = [
  { id: "r1", words: "npx eslint", createdAt: "2026-12-29T10:00:00Z" },
  { id: "r2", words: "git status", createdAt: "2026-12-28T23:30:00Z" },
];
const draw = (rules: Rules["rules"], lang: "en" | "de" = "en", busy: string | null = null) =>
  renderToStaticMarkup(createElement(RulesView, { t: copyFor(lang).rules, lang, timeZone: "UTC", held: { rules, busy, remove: async () => true } }));
const text = (html: string) => html.replace(/<[^>]+>/g, "").replaceAll("&#x27;", "'");

describe("reading and deleting rules", () => {
  it("lists them from the hub", async () => {
    const asked = hub([200, { rules: RULES }]);
    expect(await readRules()).toEqual({ ok: true, value: RULES });
    expect(asked).toEqual([["GET", "/api/v1/permission-rules", undefined]]);
  });

  it("deletes one by its id", async () => {
    const asked = hub([200, { deleted: true }]);
    expect(await deleteRule("r1")).toEqual({ ok: true, value: { deleted: true } });
    expect(asked).toEqual([["DELETE", "/api/v1/permission-rules/r1", undefined]]);
  });

  it("says what the hub refused", async () => {
    hub([404, { error: "no such rule", code: "not_found" }]);
    expect(await deleteRule("gone")).toEqual({ ok: false, error: "Not found. (no such rule)" });
  });
});

describe("the rules card", () => {
  it("lists each rule's words with when it was given and a delete named after it", () => {
    const html = draw(RULES);
    expect(html.match(/data-testid="rule"/g)).toHaveLength(2);
    expect(html).toContain("<code");
    expect(text(html)).toContain("npx eslint");
    expect(text(html)).toContain("Given Dec 29, 2026");
    expect(html).toContain('aria-label="Delete the rule git status"');
  });

  it("says in one sentence what a rule means, in English and German", () => {
    expect(text(draw(RULES))).toContain(
      "holds in every folder of every station you direct, reads only the command's text, and on an organization's station the rules of each of its admins apply",
    );
    expect(text(draw(RULES, "de"))).toContain(
      "gilt in jedem Ordner jeder Station, die du lenkst, liest nur den Text des Befehls, und auf der Station einer Organisation gelten die Regeln jedes ihrer Admins",
    );
  });

  it("says how a rule is made when there is none", () => {
    expect(text(draw([]))).toContain("press “Allow … from now on” on its prompt");
    expect(draw([])).not.toContain('data-testid="rules"');
    expect(text(draw([], "de"))).toContain("… ab jetzt erlauben");
  });

  it("says while reading and when the rules can't be read", () => {
    expect(text(draw(undefined))).toContain("Reading your rules");
    expect(text(draw(null))).toContain("could not be read");
  });

  it("disables the deletes while one is sent", () => {
    expect((draw(RULES, "en", "r1").match(/<button[^>]*>/g) ?? []).every(b => /\sdisabled=""/.test(b))).toBe(true);
  });
});
