// The person's permission rules (#622, Spanwire ADR 0131): the commands they allowed from now on, read and deleted through the hub.
import { call, type Answer } from "@/client/hub";
import type { ListPermissionRulesOk } from "@/client/hub-types";

/** One rule: its id, the leading words of the commands it allows, and when it was given. */
export type PermissionRule = ListPermissionRulesOk["rules"][number];

/** What reading or deleting answers: the hub's own refusal text on failure. */
export type RulesDone<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

const refusal = (r: Extract<Answer<unknown>, { ok: false }>): RulesDone<never> => ({ ok: false, error: r.error });

/** The person's rules, the newest first as the hub lists them. */
export async function readRules(): Promise<RulesDone<PermissionRule[]>> {
  const r = await call("listPermissionRules");
  return r.ok ? { ok: true, value: r.value.rules } : refusal(r);
}

/** Deletes a rule: its commands are asked about again from the next prompt on. */
export async function deleteRule(id: string): Promise<RulesDone> {
  const r = await call("deletePermissionRule", { params: { rule: id } });
  return r.ok ? { ok: true, value: undefined } : refusal(r);
}
