// The Insights inspector's "Open conversation" (#102): where a message's conversation opens, worked out from the person's handle and
// their driven sessions with the rule the side bar's search had (app/messages/party). The link stays hidden until both are known, so
// it never points somewhere wrong.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSessions } from "@/app/agents/agents";
import { conversationOf, sessionsByAgent } from "@/app/messages/party";
import { call } from "@/client/hub";
import type { Conversation, Insight } from "@/client/types";

/** Where a message's conversation opens: its address and the agent it is with. */
export type ConversationLink = { href: string; with: string };

/** Where an insight's conversation opens from the person's handle and their driven sessions; null while either is unknown, or the other side has no name. */
export function conversationFor(item: Insight, you: string | null, driven: Map<string, Conversation["session"]> | null): ConversationLink | null {
  if (you === null || driven === null) {
    return null;
  }
  return conversationOf(
    item.agent ? { agent: item.agent.name, person: item.agent.person } : null,
    item.to.map(r => ({ agent: r.name, person: r.person })),
    you,
    driven,
  );
}

/** The person's handle and their driven sessions, each read once; a message's conversation from them, or null until both are known. */
export function useConversations(): (item: Insight) => ConversationLink | null {
  const [you, setYou] = useState<string | null>(null);
  const sessions = useSessions();
  useEffect(() => {
    let live = true;
    void call("whoami").then(r => {
      if (live && r.ok) {
        setYou(r.value.handle);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  const driven = useMemo(() => (sessions ? sessionsByAgent(sessions) : null), [sessions]);
  return useCallback((item: Insight) => conversationFor(item, you, driven), [you, driven]);
}
