// The labels that start work on a repository's open issues (Spanwire/web #96): what it reads of the hub's plugin labels, and what saving
// and removing ask. A place is owner/repository; a label is what puts its open issues on the boards of the workspaces it feeds.
import type { ListPluginLabelsOk } from "@/client/hub-types";
import { call, type Answer } from "@/client/hub";
import { ask, GITHUB, type GithubDone } from "./github";

/** One place's rule: the label, and the workspaces the place feeds now, whose boards its labelled issues go on. */
export type LabelRule = ListPluginLabelsOk["labels"][number];

/** Every rule of the person, or the hub's refusal. */
export type LabelsDone = GithubDone<{ labels: LabelRule[] }>;

/** The hub's answer as the rules, or its refusal. */
function labelsDone(r: Answer<ListPluginLabelsOk>): LabelsDone {
  return r.ok ? { ok: true, labels: r.value.labels } : { ok: false, status: r.status, error: r.error };
}

/** The rules the person has, for every place they chose. */
export async function readLabels(): Promise<LabelsDone> {
  const r = await ask(call("listPluginLabels", { params: { plugin: GITHUB } }));
  return labelsDone(r);
}

/** Sets a place's label; a blank one leaves it out, so the hub takes the default label. */
export async function saveLabel(place: string, label: string): Promise<LabelsDone> {
  const typed = label.trim();
  const body = typed === "" ? { place } : { place, label: typed };
  const r = await ask(call("setPluginLabel", { params: { plugin: GITHUB }, body }));
  return labelsDone(r);
}

/** Ends a place's label; the tasks it put on the board stay. */
export async function removeLabel(place: string): Promise<LabelsDone> {
  const r = await ask(call("removePluginLabel", { params: { plugin: GITHUB }, query: { place } }));
  return labelsDone(r);
}
