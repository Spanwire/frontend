// What GitHub's parts share (Spanwire/web #94, #95): the plugin's name at the hub, how a call ends, and how a refusal is said.
import type { Answer } from "@/client/hub";
import type { Copy } from "@/components/copy";
import { hubRefusalText } from "@/components/failure";

/** The plugin's name at the hub. */
export const GITHUB = "github";

/** An action's end: done, or the hub's refusal. */
export type GithubDone<T = object> = ({ ok: true } & T) | { ok: false; status: number; error: string };

/** A call's answer, never rejected: no network, or a proxy's error page instead of the hub's answer, is a refusal with status 0. */
export const ask = <T>(answer: Promise<Answer<T>>): Promise<Answer<T>> => answer.catch(() => ({ ok: false, status: 0, error: "", code: "unreachable" }));

/** Why something didn't work, in the reader's language. */
export function failureText(t: Copy, r: { status: number; error: string }): string {
  return r.status === 0 ? t.github.unreachable : hubRefusalText(t, r);
}
