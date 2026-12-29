// A driven session's conversation (#222, #268, Spanwire/web #15): assistant-ui's ready-made thread and composer (web#154,
// components/assistant-ui), in this app's words and with what is Spanwire's own put into its slots: the person's images and Claude's
// answers, thinking and tool calls are assistant-ui's; messages other agents sent through Spanwire are marked as kept there.
import { useAssistantDataUI, useAuiState, type DataMessagePartProps } from "@assistant-ui/react";
import { useMemo, type ReactNode } from "react";
import { Thread } from "@/components/assistant-ui/elements/thread.aui";
import { ToolFallbackContent, ToolFallbackResult, ToolFallbackRoot, ToolFallbackTrigger } from "@/components/assistant-ui/elements/tool-fallback.aui";
import { WORDS, type ThreadWords } from "@/components/assistant-ui/words";
import { useSendHint } from "@/components/composer-keys";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Markdown } from "@/components/Markdown";
import type { DrivenView } from "@/client/types";
import { cn } from "@/lib/utils";
import { ComposerNotes, PlusMenu, useInputProps } from "./Composer";
import type { SessionCopy } from "./copy";
import type { Item } from "./timeline";
import { toolParts, WIRE } from "./ToolSteps";
import { useEarlierOnScroll } from "./use-scroll-up";

type Tool = Extract<Item, { kind: "tool" }>;
type Message = Extract<Item, { kind: "message" }>;
type Sent = Tool & { sent: { to: string; text: string } };

/** The line over a message on Spanwire: from or to whom, and that it is kept there. */
function WireLine({ text, t }: { text: string; t: SessionCopy }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-label text-muted-foreground">
      <Icon icon={ACTION_ICONS.send} className="self-center! transform-none!" />
      {text}
      <span aria-hidden="true">·</span>
      {t.keptOnSpanwire}
    </span>
  );
}

/** A message another agent sent through Spanwire, as it came into the session: who, from which workspace, and its text. */
function MessageRow({ x, t }: { x: Message; t: SessionCopy }) {
  return (
    <div className={cn("grid justify-self-start gap-1", WIRE)} data-testid="timeline-message">
      <WireLine text={fill(t.messageFrom, { from: x.from, workspace: x.workspace })} t={t} />
      <Markdown text={x.text} />
    </div>
  );
}

/** A message the session sent through Spanwire (its send_message call), as its reply: to whom, its text, and whether it failed. */
function SentRow({ x, t }: { x: Sent; t: SessionCopy }) {
  const status = (t as Record<string, string>)[`toolStatus_${x.status}`] ?? x.status;
  return (
    <div className={cn("my-1 grid justify-self-start gap-1", WIRE)} data-testid="timeline-sent" data-status={x.status}>
      <WireLine text={fill(t.messageTo, { to: x.sent.to })} t={t} />
      <Markdown text={x.sent.text} />
      {x.status !== "completed" && <p className="text-label text-muted-foreground">{status}</p>}
      {x.status === "failed" && x.output && (
        <ToolFallbackRoot>
          <ToolFallbackTrigger label={t.output} status="incomplete" />
          <ToolFallbackContent>
            <ToolFallbackResult result={x.output} />
          </ToolFallbackContent>
        </ToolFallbackRoot>
      )}
    </div>
  );
}

/** Spanwire's own parts of the conversation, drawn by name (session-thread.ts). */
export const spanwireParts = (t: SessionCopy) => ({
  message: ({ data }: DataMessagePartProps<Message>) => <MessageRow x={data} t={t} />,
  sent: ({ data }: DataMessagePartProps<Sent>) => <SentRow x={data} t={t} />,
  notice: ({ data }: DataMessagePartProps<{ text: string }>) => <p className="my-1 text-sm text-muted-foreground">{data.text}</p>,
});

/** Tells assistant-ui how Spanwire's own parts are drawn. */
function SpanwireParts({ t }: { t: SessionCopy }) {
  const parts = useMemo(() => spanwireParts(t), [t]);
  useAssistantDataUI({ name: "message", render: parts.message });
  useAssistantDataUI({ name: "sent", render: parts.sent });
  useAssistantDataUI({ name: "notice", render: parts.notice });
  return null;
}

/** Over the messages: the mark a scroll up to loads older ones at, and, once there are none, that this is the start. */
function Start({ t }: { t: SessionCopy }) {
  const top = useEarlierOnScroll();
  const start = useAuiState(s => !s.thread.hasEarlier && !s.thread.isLoading && s.thread.messages.length > 0);
  return (
    <>
      <div ref={top} />
      {start && <p className="mb-6 self-center text-label text-muted-foreground">{t.start}</p>}
    </>
  );
}

/** The words assistant-ui's copies show, from the page's. */
const wordsOf = (t: SessionCopy): ThreadWords => ({
  conversation: t.timeline,
  composer: t.composer,
  loading: t.connecting,
  loadEarlier: t.earlier,
  loadingEarlier: t.loadingEarlier,
  scrollToBottom: t.scrollToBottom,
  you: t.you,
  agent: t.agent,
  thought: t.thought,
  result: t.output,
  copy: t.copy,
  send: t.send,
  stop: t.cancel,
  dictate: t.dictate,
  stopDictating: t.stopDictating,
  addImages: t.addImages,
  previewImage: "{name}",
  close: t.closeImage,
  sentImage: t.sentImage,
  removeImage: t.removeImage,
  loadImage: t.loadImage,
});

/** The thread's own parts, in this session's words. */
function useParts(t: SessionCopy) {
  return useMemo(() => ({ ...toolParts(t), Welcome: () => <p className="mb-6 text-sm text-muted-foreground">{t.empty}</p> }), [t]);
}

type Props = {
  /** The page's header, at the top of what scrolls. */
  header: ReactNode;
  /** Over the conversation: what the page is, the session's title, what keeps it from being live. */
  above: ReactNode;
  /** Beside the conversation on a wide screen, over it on a narrow one: the plan and the subagents. */
  panels: ReactNode;
  /** Over the composer: what waits on the person. */
  footer: ReactNode;
  /** Stands in for the composer (an archived session). */
  instead: ReactNode | undefined;
  session: DrivenView;
  maxText: number;
  /** The mode and model, behind the composer's +. */
  settings: ReactNode;
  onStop: (() => Promise<void>) | undefined;
  onBlocked: (blocked: boolean) => void;
  live: string;
  t: SessionCopy;
};

/** The page as a chat: everything scrolls in the thread's viewport, and the composer stays at its foot, always in reach. */
export function SessionThread({ header, above, panels, footer, instead, session, maxText, settings, onStop, onBlocked, live, t }: Props) {
  const words = useMemo(() => wordsOf(t), [t]);
  const components = useParts(t);
  return (
    <WORDS value={words}>
      <SpanwireParts t={t} />
      <div className="h-full" data-testid="driven-session" data-live={live}>
        <Thread
          components={components}
          header={header}
          aside={panels}
          above={
            <>
              <div className="mb-4 grid gap-4 empty:hidden">{above}</div>
              <Start t={t} />
            </>
          }
          footer={footer}
          composer={instead}
          composerStart={<PlusMenu settings={settings} t={t} />}
          composerNotes={<ComposerNotes session={session} onBlocked={onBlocked} t={t} />}
          inputProps={useInputProps(session, maxText, t)}
          sendHint={useSendHint(t)}
          onStop={onStop}
        />
      </div>
    </WORDS>
  );
}
