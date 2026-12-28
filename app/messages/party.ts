// The chat's parties on the client: an agent by name and owner, and its key; the same as the hub's (backend/domain/chat.ts), kept here
// because the UI knows the hub only from its API (#316).
import type { Conversation, Party } from "@/client/types";

/** The key of a party: its agent and its owner. */
export const keyOf = (p: Party): string => `${p.agent}@${p.person}`;

/** Where a conversation opens: a driven session's page when the agent is one of the person's sessions (its messages show there, one
 * conversation with its prompts), else the chat with the agent. */
export const conversationHref = (c: { key: string; session: { station: string; session: string } | null }): string =>
  c.session ? `/sessions/${encodeURIComponent(c.session.station)}/${encodeURIComponent(c.session.session)}` : `/messages?with=${encodeURIComponent(c.key)}`;

/** The person's driven sessions by the agent each works as: where a conversation with that agent is (ADR 0059). */
export function sessionsByAgent(
  sessions: { agent?: string | null; kind: string; stationId: string; sessionId: string }[],
): Map<string, Conversation["session"]> {
  const by = new Map<string, Conversation["session"]>();
  for (const x of sessions) {
    if (x.agent && x.kind === "driven") {
      by.set(x.agent, { station: x.stationId, session: x.sessionId });
    }
  }
  return by;
}

/** One side of a message: an agent's name and its person's handle, each missing when the hub doesn't say. */
export type Side = { agent: string | null; person: string | null };

/**
 * Where a message's conversation opens (the rule the side bar's search had, #316): the other side is the sender when the person didn't
 * write it, else the first recipient with a name; a message to one of the person's driven sessions opens that session's page, else the
 * chat with the agent. Null when the other side has no name, so there is nothing to open.
 */
export function conversationOf(
  from: Side | null,
  to: Side[],
  you: string,
  driven: Map<string, Conversation["session"]>,
): { href: string; with: string } | null {
  const mine = from !== null && from.agent === you && from.person === you;
  const other = mine || from === null ? (to.find(x => x.agent) ?? null) : from;
  if (!other?.agent || other.person === null) {
    return null;
  }
  const session = other.person === you ? (driven.get(other.agent) ?? null) : null;
  return { href: conversationHref({ key: keyOf({ agent: other.agent, person: other.person }), session }), with: other.agent };
}
