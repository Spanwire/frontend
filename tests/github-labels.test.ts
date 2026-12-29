// The labels that start work, per repository (Spanwire/web #96): what it asks of the hub's plugin labels, and what its part shows.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { copyFor } from "@/components/copy";
import { readLabels, removeLabel, saveLabel } from "@/components/github/labels";
import type { LabelRule } from "@/components/github/labels";
import { RepositoryLabelsView } from "@/components/github/RepositoryLabels";
import type { RepositoryLabelsState } from "@/components/github/useRepositoryLabels";
import { hub } from "./fake-hub";

afterEach(() => vi.unstubAllGlobals());

const LABELS = "/api/v1/plugins/github/labels";
const RULE = { place: "acme/app", label: "ready", workspaces: ["w1"] };

describe("what the labels ask of the hub", () => {
  it("reads every rule", async () => {
    const asked = hub([200, { labels: [RULE] }]);
    expect(await readLabels()).toEqual({ ok: true, labels: [RULE] });
    expect(asked).toEqual([["GET", LABELS, undefined]]);
  });

  it("sets a place's label, trimmed", async () => {
    const asked = hub([200, { labels: [RULE] }]);
    expect(await saveLabel("acme/app", "  ready  ")).toEqual({ ok: true, labels: [RULE] });
    expect(asked).toEqual([["PUT", LABELS, { place: "acme/app", label: "ready" }]]);
  });

  it("leaves the label out when it is empty, so the hub takes the default", async () => {
    const asked = hub([200, { labels: [] }], [200, { labels: [] }]);
    await saveLabel("acme/app", "");
    await saveLabel("acme/app", "   ");
    expect(asked).toEqual([
      ["PUT", LABELS, { place: "acme/app" }],
      ["PUT", LABELS, { place: "acme/app" }],
    ]);
    expect(asked[0][2]).not.toHaveProperty("label");
  });

  it("ends a place's label by its place in the query", async () => {
    const asked = hub([200, { labels: [] }]);
    expect(await removeLabel("acme/app")).toEqual({ ok: true, labels: [] });
    expect(asked).toEqual([["DELETE", `${LABELS}?place=acme%2Fapp`, undefined]]);
  });

  it("says that a conflicting label is refused, with the hub's words", async () => {
    hub([409, { error: "that label is taken" }]);
    expect(await saveLabel("acme/app", "ready")).toEqual({ ok: false, status: 409, error: "that label is taken" });
  });
});

function show(state: Partial<RepositoryLabelsState>, places: string[] = ["acme/app", "acme/web"], lang: "en" | "de" = "en") {
  const full: RepositoryLabelsState = { result: { ok: true, labels: [RULE] }, busy: false, save: () => {}, remove: () => {}, retry: () => {}, ...state };
  return renderToStaticMarkup(createElement(RepositoryLabelsView, { copy: copyFor(lang), places, state: full }));
}

describe("what the labels part shows", () => {
  it("is nothing without a place", () => {
    expect(show({}, [])).toBe("");
  });

  it("says that the labels are read while they are", () => {
    const html = show({ result: null });
    expect(html).toContain("Reading your labels");
    expect(html).toContain("Labels that start work");
  });

  it("always shows the warning, above the rows", () => {
    const html = show({});
    expect(html).toContain("Setting the label starts work on your stations");
    expect(html.indexOf("Setting the label")).toBeLessThan(html.indexOf("Label for acme/app"));
  });

  it("offers to set up a place without a rule, with the default placeholder and no removal", () => {
    const html = show({}, ["acme/web"]);
    expect(html).toContain("Label for acme/web");
    expect(html).toContain('placeholder="ready-for-agent"');
    expect(html).toContain('maxLength="50"');
    expect(html).toContain(">Set up</button>");
    expect(html).not.toContain("Remove label");
    expect(html).not.toContain("Tasks already on the board stay.");
  });

  it("shows a rule's label in the input, with saving and removing", () => {
    const html = show({});
    expect(html).toContain('value="ready"');
    expect(html).toContain(">Save label</button>");
    expect(html).toContain(">Remove label</button>");
    expect(html).toContain("Tasks already on the board stay.");
  });

  it("says that no workspace is fed when the rule's workspaces are empty", () => {
    const html = show({ result: { ok: true, labels: [{ ...RULE, workspaces: [] }] } });
    expect(html).toContain("This repository feeds no workspace yet");
  });

  it("says why the labels can't be read, with a retry", () => {
    const html = show({ result: { ok: false, status: 409, error: "again" } });
    expect(html).toContain(">Try again</button>");
    expect(html).not.toContain("Label for acme/app");
  });

  it("is in German, with du", () => {
    const html = show({}, ["acme/web"], "de");
    expect(html).toContain("Labels, die Arbeit starten");
    expect(html).toContain("Das Setzen des Labels startet Arbeit");
    expect(html).toContain("Label für acme/web");
    expect(html).toContain(">Einrichten</button>");
    expect(show({}, ["acme/app"], "de")).toContain(">Label speichern</button>");
    const rule: LabelRule = { ...RULE, workspaces: [] };
    expect(show({ result: { ok: true, labels: [rule] } }, ["acme/app"], "de")).toContain("Dieses Repository speist noch keinen");
  });
});
