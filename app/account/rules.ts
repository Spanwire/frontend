// The person's permission rules (#622, Spanwire ADR 0131): the commands they allowed from now on, read and deleted through the hub.
import { call } from "@/client/hub";
import type { ListPermissionRulesOk } from "@/client/hub-types";
import { done, type Done } from "../sessions/run-as";

/** One rule: its id, the leading words of the commands it allows, and when it was given. */
export type PermissionRule = ListPermissionRulesOk["rules"][number];

/** The person's rules, as the hub lists them (by their words); a refusal in the page's language. */
export const readRules = (): Promise<Done<PermissionRule[]>> => done(call("listPermissionRules"), v => v.rules);

/** Deletes a rule: its commands are asked about again from the next prompt on. */
export const deleteRule = (id: string): Promise<Done<unknown>> => done(call("deletePermissionRule", { params: { rule: id } }));
