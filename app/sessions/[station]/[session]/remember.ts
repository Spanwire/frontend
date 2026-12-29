// "Allow from now on" on a permission prompt (#622, Spanwire ADR 0131). The prompt on screen is ACP's session/request_permission, which carries
// no rule and cannot send `remember`; the rule is in the same request as the session's state lists it. This joins the two by the tool call.
import type { RequestPermissionRequest } from "@agentclientprotocol/sdk";
import type { OpenRequest } from "@/client/types";
import { toolCallOf } from "./acp-permissions";

/** What answering a prompt with "from now on" sends to the hub: the state's request, the prompt's allow_once option, and the rule's words. */
export type Remembering = { request: string; option: string; rule: string };

/**
 * The rule the prompt would add, with what it takes to give it; null when the hub names none (always asked), the request is answered
 * already, or the prompt has no single allow_once option to send.
 */
export function rememberOf(prompt: RequestPermissionRequest, requests: OpenRequest[]): Remembering | null {
  const q = requests.find(r => r.kind === "permission" && !r.answeredBy && r.rule && toolCallOf(r) === prompt.toolCall.toolCallId);
  const once = prompt.options.filter(o => o.kind === "allow_once");
  return q?.rule && once.length === 1 ? { request: String(q.id), option: once[0]!.optionId, rule: q.rule } : null;
}
