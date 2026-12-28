import type { Language } from "@/client/language";
import { copyFor, type Copy } from "@/components/copy";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import { NAV_ICONS } from "@/components/icons";
import { AppShell } from "@/components/shell/Shell";
import { PageHeader } from "@/components/shell/PageHeader";
import { Chat } from "./Chat";
import { MAX_TEXT, useMessages } from "./messages";

/** The tab's action while something is unread: marking everything read. */
function MarkAllRead({ unread, markRead, t }: { unread: number; markRead: FormAction; t: Copy }) {
  if (!unread) {
    return null;
  }
  return (
    <ActionForm action={markRead} submit={t.dash.markRead} failed={t.failed}>
      <input type="hidden" name="done" value={t.dash.markedRead} />
    </ActionForm>
  );
}

/** The tab: an open conversation is a tab of its own, named after the agent; the list and a new message are the area's root. */
function tabOf(open: string | undefined, chat: { conversations: { key: string; agent: string }[] }, t: Copy) {
  const c = open ? chat.conversations.find(x => x.key === open) : undefined;
  if (!open || open === "new") {
    return { title: t.messagesPage.title, area: true };
  }
  return { title: c?.agent ?? open.split("@")[0]!, href: `/messages?with=${encodeURIComponent(open)}` };
}

/**
 * The person's messages as a chat (#239): one conversation per agent they write with, live (#238), and new messages to agents picked from
 * suggestions (#237). A search here (?q=) opens in Insights instead (#126).
 */
export function MessagesView({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  const { q, open, chat, setChat, clock, markAllRead } = useMessages(t, lang);
  const place = { nav: "messages" as const, here: t.nav.messages };
  // While the hook sends a search on to Insights (#126), there is nothing to show here.
  if (q) {
    return null;
  }
  const unread = chat?.conversations.reduce((n, c) => n + c.unread, 0) ?? 0;
  return (
    <AppShell lang={lang} place={place}>
      <main className="flex h-full min-h-0 flex-col">
        <PageHeader
          {...tabOf(open || undefined, chat ?? { conversations: [] }, t)}
          icon={NAV_ICONS.messages}
          actions={<MarkAllRead unread={unread} markRead={markAllRead} t={t} />}
        />
        <div className="min-h-0 flex-1">{chat && <Chat chat={chat} setChat={setChat} open={open} clock={clock} maxText={MAX_TEXT} t={t.chat} />}</div>
      </main>
    </AppShell>
  );
}
