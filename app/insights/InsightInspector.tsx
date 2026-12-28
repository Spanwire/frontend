// The Insights inspector (#102): the chosen row read in full beside the list — its kind and time, who and where, its text as plain text,
// and the way into the conversation or the task. What is null is left out, with its label; an entry has no link.
import type { ReactNode } from "react";
import { useDates } from "next-app-kit-ui";
import { STATE_LOOK } from "@/app/tasks/TaskCard";
import type { Insight } from "@/client/types";
import Link from "@/components/Link";
import type { Copy } from "@/components/copy";
import { ACTION_ICONS, Icon, INSIGHT_ICONS } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConversations, type ConversationLink } from "./conversation";
import { peopleOf } from "./insights";

const LABEL = "tabular-nums text-label font-medium tracking-[0.04em] text-faint";

/** One labelled fact: the label above the value; only drawn when there is a value. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 text-sm">
      <span className={LABEL}>{label}</span>
      <span className="break-words">{children}</span>
    </div>
  );
}

/** The kind with its icon, a task's state beside it, and when it happened. */
function Head({ item, when, t }: { item: Insight; when: (at: string) => string; t: Copy }) {
  const state = item.state && item.state in STATE_LOOK ? (item.state as keyof typeof STATE_LOOK) : null;
  return (
    <div className="grid gap-1.5">
      <p className="flex flex-wrap items-center gap-1.5">
        <Icon icon={INSIGHT_ICONS[item.kind]} />
        <span className={`${LABEL} uppercase`}>{t.insights.kinds[item.kind]}</span>
        {state && <Badge variant={STATE_LOOK[state]}>{t.tasks.states[state]}</Badge>}
      </p>
      <time dateTime={item.time} className="tabular-nums text-muted-foreground">
        {when(item.time)}
      </time>
    </div>
  );
}

/** Who the row is about and where: its sender, a message's named recipients, its workspace — each only when there is one. */
function Facts({ item, t }: { item: Insight; t: Copy }) {
  const people = peopleOf(item);
  return (
    <div className="grid gap-3 text-sm">
      {people.from && <Fact label={t.insights.from}>{people.from}</Fact>}
      {people.to.length > 0 && <Fact label={t.chat.to}>{people.to.join(", ")}</Fact>}
      {item.workspace && <Fact label={t.insights.workspace}>{item.workspace.name}</Fact>}
    </div>
  );
}

/** The note under cut text: that this is only the beginning, and, where the row has a link, that the link has the whole. */
function cutNote(t: Copy, hasLink: boolean): string {
  return hasLink ? `${t.insights.onlyBeginning} ${t.insights.linkHasWhole}` : t.insights.onlyBeginning;
}

/** What the row says, in full: its text as plain text with its line breaks kept, and the cut's note when the hub gave only the beginning. */
function What({ item, note }: { item: Insight; note: string }) {
  return (
    <div className="grid gap-2 text-sm">
      <p className="whitespace-pre-wrap break-words">{item.what}</p>
      {item.what_cut && <p className="text-muted-foreground">{note}</p>}
    </div>
  );
}

/** A message's way into its conversation, drawn once the person's handle and sessions are known. */
function MessagePart({ conversation, t }: { conversation: ConversationLink | null; t: Copy }) {
  if (!conversation) {
    return null;
  }
  return (
    <Button asChild variant="secondary">
      <Link href={conversation.href}>
        <Icon icon={ACTION_ICONS.to} />
        {t.insights.openConversation}
      </Link>
    </Button>
  );
}

/** A task's own facts: when it ended, its result in full with the cut's note, and the way to its page. */
function TaskPart({ item, when, t, note }: { item: Insight; when: (at: string) => string; t: Copy; note: string }) {
  return (
    <>
      {item.ended && <Fact label={t.insights.ended}>{when(item.ended)}</Fact>}
      {item.result && (
        <div className="grid gap-1 text-sm">
          <span className={LABEL}>{t.tasks.result}</span>
          <p className="whitespace-pre-wrap break-words">{item.result}</p>
          {item.result_cut && <p className="text-muted-foreground">{note}</p>}
        </div>
      )}
      {item.path && (
        <Button asChild variant="secondary">
          <Link href={item.path}>
            <Icon icon={ACTION_ICONS.to} />
            {t.insights.openTask}
          </Link>
        </Button>
      )}
    </>
  );
}

/** A journal entry's why and what it decided against, each only when the entry has it; an entry has no link. */
function EntryPart({ item, t }: { item: Insight; t: Copy }) {
  return (
    <>
      {item.why && <Fact label={t.insights.why}>{item.why}</Fact>}
      {item.against && <Fact label={t.insights.against}>{item.against}</Fact>}
    </>
  );
}

type InspectorProps = { item: Insight; t: Copy };

/** The chosen insight in full: its kind and time, who and where, its text as plain text, and the way into the conversation or the task. */
export function InsightInspector({ item, t }: InspectorProps) {
  const when = useDates("long");
  const openConversation = useConversations();
  const conversation = item.kind === "message" ? openConversation(item) : null;
  const note = cutNote(t, conversation !== null || (item.kind === "task" && item.path !== null));
  return (
    <div className="flex flex-col gap-4" data-testid="inspector">
      <Head item={item} when={when} t={t} />
      <Facts item={item} t={t} />
      <What item={item} note={note} />
      {item.kind === "task" && <TaskPart item={item} when={when} t={t} note={note} />}
      {item.kind === "entry" && <EntryPart item={item} t={t} />}
      {item.kind === "message" && <MessagePart conversation={conversation} t={t} />}
    </div>
  );
}
