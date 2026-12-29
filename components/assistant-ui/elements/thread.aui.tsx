"use client";

// assistant-ui's ready-made thread (registry: thread), copied here and ours. What this app changed: the words come from ../words; the page
// has slots (header, aside, above, footer, a composer of its own, what starts the action row, notes, the input's props, a stop button next
// to send); and what nothing here can do is taken out (editing, reloading, branches, feedback, voice, suggestions, files).
import { ComposerAttachments, ComposerAddAttachment, UserMessageAttachments } from "@/components/assistant-ui/elements/attachment.aui";
import { MarkdownText } from "@/components/assistant-ui/elements/markdown-text";
import { Reasoning, ReasoningContent, ReasoningRoot, ReasoningText, ReasoningTrigger } from "@/components/assistant-ui/elements/reasoning.aui";
import { TooltipIconButton } from "@/components/assistant-ui/elements/tooltip-icon-button";
import { useWords } from "@/components/assistant-ui/words";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  ActionBarPrimitive,
  AuiIf,
  type AssistantState,
  ComposerPrimitive,
  groupPartByType,
  MessagePrimitive,
  ThreadPrimitive,
  type ToolCallMessagePartComponent,
  useAuiState,
} from "@assistant-ui/react";
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, CopyIcon, MicIcon, SquareIcon } from "lucide-react";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type FC,
  type PropsWithChildren,
  type ReactNode,
} from "react";

export type ThreadGroupPart = MessagePrimitive.GroupedParts.GroupPart;

/** The parts of the thread the page draws its own way. Keep the object stable: each is a component. */
export type ThreadComponents = {
  Welcome: ComponentType;
  ToolFallback: ToolCallMessagePartComponent;
  ToolGroup: ComponentType<PropsWithChildren<{ group: ThreadGroupPart }>>;
};

export type ThreadProps = {
  components: ThreadComponents;
  /** At the top of what scrolls. */
  header?: ReactNode;
  /** Beside the conversation on a wide screen. */
  aside?: ReactNode;
  /** Over the messages. */
  above?: ReactNode;
  /** Over the composer, staying with it at the foot. */
  footer?: ReactNode;
  /** Stands in for the composer. */
  composer?: ReactNode | undefined;
  /** At the start of the composer's action row. */
  composerStart?: ReactNode;
  /** Under the composer. */
  composerNotes?: ReactNode;
  inputProps?: ComponentProps<typeof ComposerPrimitive.Input>;
  /** The send button's tooltip. */
  sendHint?: string | undefined;
  /** While set, a stop button stands next to send: the runtime isn't told of the run, so that a message can be sent into it. */
  onStop?: (() => Promise<void>) | undefined;
};

const ThreadContext = createContext<ThreadProps | null>(null);
const useThread = () => useContext(ThreadContext)!;

const messageGroupBy = groupPartByType({
  reasoning: ["group-chainOfThought", "group-reasoning"],
  "tool-call": ["group-chainOfThought", "group-tool"],
  "standalone-tool-call": [],
});

// A switched thread that is still fetching its history: skeleton, not welcome.
const isHistoryLoadingView = (s: AssistantState) => s.thread.messages.length === 0 && s.thread.isLoading && !s.thread.isDisabled && !s.threads.isLoading;

const isWelcomeView = (s: AssistantState) => s.thread.messages.length === 0 && !s.thread.isLoading;

const ThreadHistorySkeleton: FC = () => (
  <div
    data-slot="aui_thread-history-skeleton"
    role="status"
    className="animate-in fade-in fill-mode-both flex flex-col gap-y-6 [animation-delay:150ms] [animation-duration:200ms]"
  >
    <span className="sr-only">{useWords().loading}</span>
    <Skeleton className="ml-auto h-9 w-2/5 rounded-xl motion-reduce:animate-none" />
    <div className="flex flex-col gap-y-2">
      <Skeleton className="h-4 w-11/12 motion-reduce:animate-none" />
      <Skeleton className="h-4 w-4/5 motion-reduce:animate-none" />
      <Skeleton className="h-4 w-3/5 motion-reduce:animate-none" />
    </div>
  </div>
);

export const Thread: FC<ThreadProps> = props => (
  <ThreadContext.Provider value={props}>
    <ThreadRoot />
  </ThreadContext.Provider>
);

const ThreadRoot: FC = () => {
  const { components, header, aside, above, footer, composer } = useThread();
  const words = useWords();
  const { Welcome } = components;
  return (
    <ThreadPrimitive.Root
      className="aui-root aui-thread-root bg-background @container flex h-full flex-col"
      style={{
        ["--thread-max-width" as string]: "48rem",
        ["--composer-bg" as string]: "color-mix(in oklab, var(--color-muted) 30%, var(--color-background))",
        ["--composer-radius" as string]: "1rem",
        ["--composer-padding" as string]: "8px",
      }}
    >
      <ThreadPrimitive.Viewport
        data-slot="aui_thread-viewport"
        data-testid="session-thread"
        className="relative flex flex-1 flex-col overflow-x-hidden overflow-y-auto"
      >
        {header}
        <div className="mx-auto flex w-full max-w-[1100px] shrink-0 grow flex-col gap-4 px-4 pt-4 max-nav:px-3 lg:flex-row lg:justify-center">
          <section aria-label={words.conversation} className="mx-auto flex w-full max-w-(--thread-max-width) min-w-0 grow flex-col">
            {above}
            <AuiIf condition={isWelcomeView}>
              <Welcome />
            </AuiIf>
            <AuiIf condition={isHistoryLoadingView}>
              <ThreadHistorySkeleton />
            </AuiIf>

            <ThreadLoadEarlier />

            <div data-slot="aui_message-group" className="mb-8 flex flex-col gap-y-6 empty:hidden">
              <ThreadPrimitive.Messages>{() => <ThreadMessage />}</ThreadPrimitive.Messages>
            </div>

            <ThreadPrimitive.ViewportFooter className="aui-thread-viewport-footer bg-background sticky bottom-0 z-10 mt-auto flex flex-col gap-2 overflow-visible rounded-t-(--composer-radius) pt-2 pb-3">
              <ThreadScrollToBottom />
              {footer}
              {composer ?? <Composer />}
            </ThreadPrimitive.ViewportFooter>
          </section>
          {aside}
        </div>
      </ThreadPrimitive.Viewport>
    </ThreadPrimitive.Root>
  );
};

const ThreadMessage: FC = () => {
  const role = useAuiState(s => s.message.role);
  return role === "user" ? <UserMessage /> : <AssistantMessage />;
};

/** Only the newest turn is a live region: what comes now is read out, a page of older turns loading over it isn't. */
const useLive = () => (useAuiState(s => s.message.isLast) ? "polite" : undefined);

const FOCUSABLE_SELECTOR = "a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1']):not([disabled])";

const nextFocusable = (start: Element) => {
  for (let element = start.nextElementSibling; element; element = element.nextElementSibling) {
    const target = element.matches(FOCUSABLE_SELECTOR) ? element : element.querySelector(FOCUSABLE_SELECTOR);
    if (target instanceof HTMLElement) return target;
  }
  return null;
};

const ThreadLoadEarlier: FC = () => {
  const words = useWords();
  const visible = useAuiState(s => s.thread.hasEarlier || s.thread.isLoadingEarlier);
  const loading = useAuiState(s => s.thread.isLoadingEarlier);
  const slotRef = useRef<HTMLDivElement>(null);
  const focusedRef = useRef<Element | null>(null);

  // The last page removes the button; a keyboard user on it continues from the
  // next control in tab order rather than from the document body.
  useLayoutEffect(() => {
    const focused = focusedRef.current;
    const slot = slotRef.current;
    if (visible || !focused || focused.isConnected || !slot) return;
    focusedRef.current = null;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    nextFocusable(slot)?.focus();
  }, [visible]);

  return (
    <div
      ref={slotRef}
      className="contents"
      onFocus={event => {
        focusedRef.current = event.target;
      }}
    >
      <span role="status" className="sr-only">
        {loading ? words.loadingEarlier : ""}
      </span>
      {visible && (
        <ThreadPrimitive.LoadEarlier asChild>
          <Button
            variant="ghost"
            size="sm"
            data-slot="aui_thread-load-earlier"
            data-testid="load-earlier"
            className="aui-thread-load-earlier text-muted-foreground mb-6 self-center rounded-full"
          >
            <span className={cn(loading && "shimmer motion-reduce:animate-none")}>{loading ? words.loadingEarlier : words.loadEarlier}</span>
          </Button>
        </ThreadPrimitive.LoadEarlier>
      )}
    </div>
  );
};

const ThreadScrollToBottom: FC = () => {
  const words = useWords();
  return (
    <ThreadPrimitive.ScrollToBottom asChild>
      <TooltipIconButton
        tooltip={words.scrollToBottom}
        variant="outline"
        className="aui-thread-scroll-to-bottom dark:border-border dark:bg-background dark:hover:bg-accent absolute -top-12 z-10 self-center rounded-full p-4 disabled:invisible"
      >
        <ArrowDownIcon />
      </TooltipIconButton>
    </ThreadPrimitive.ScrollToBottom>
  );
};

const Composer: FC = () => {
  const { composerNotes, inputProps } = useThread();
  const words = useWords();
  return (
    <div className="grid gap-1.5">
      <ComposerPrimitive.Root aria-label={words.composer} className="aui-composer-root relative flex w-full flex-col">
        <div
          data-slot="aui_composer-shell"
          className="border-foreground/10 focus-within:border-foreground/25 group-data-[dragging=true]/drop:border-ring flex w-full cursor-text flex-col gap-2 rounded-(--composer-radius) border bg-(--composer-bg) p-(--composer-padding) transition-[border-color] group-data-[dragging=true]/drop:border-dashed group-data-[dragging=true]/drop:bg-accent"
        >
          <ComposerAttachments />
          <ComposerPrimitive.Input
            aria-label={words.composer}
            rows={1}
            {...inputProps}
            className="aui-composer-input caret-primary placeholder:text-muted-foreground max-h-48 min-h-10 w-full resize-none bg-transparent px-2.5 py-1 text-base leading-6 outline-none disabled:opacity-50"
          />
          <ComposerAction />
        </div>
      </ComposerPrimitive.Root>
      {composerNotes}
    </div>
  );
};

const StopButton: FC<{ onStop: () => Promise<void> }> = ({ onStop }) => {
  const words = useWords();
  const [stopping, setStopping] = useState(false);
  const stop = () => {
    setStopping(true);
    const done = () => setStopping(false);
    onStop().then(done, done);
  };
  return (
    <TooltipIconButton
      tooltip={words.stop}
      side="top"
      type="button"
      variant="secondary"
      className="aui-composer-cancel size-7 rounded-full"
      aria-label={words.stop}
      disabled={stopping}
      onClick={stop}
    >
      <SquareIcon className="aui-composer-cancel-icon size-3.5 fill-current" />
    </TooltipIconButton>
  );
};

const Dictation: FC = () => {
  const words = useWords();
  const off = useAuiState(s => s.thread.isDisabled);
  const listening = useAuiState(s => s.composer.dictation != null);
  return listening ? (
    <ComposerPrimitive.StopDictation asChild>
      <TooltipIconButton
        tooltip={words.stopDictating}
        type="button"
        className="aui-composer-stop-dictation text-destructive size-7 rounded-full"
        aria-label={words.stopDictating}
        aria-pressed
      >
        <SquareIcon className="aui-composer-stop-dictation-icon size-3.5 animate-pulse fill-current motion-reduce:animate-none" />
      </TooltipIconButton>
    </ComposerPrimitive.StopDictation>
  ) : (
    <ComposerPrimitive.Dictate asChild>
      <TooltipIconButton
        tooltip={words.dictate}
        type="button"
        className="aui-composer-dictate text-muted-foreground hover:text-foreground size-7 rounded-full"
        aria-label={words.dictate}
        aria-pressed={false}
        disabled={off}
      >
        <MicIcon className="aui-composer-dictate-icon size-4" />
      </TooltipIconButton>
    </ComposerPrimitive.Dictate>
  );
};

const ComposerAction: FC = () => {
  const { composerStart, sendHint, onStop } = useThread();
  const words = useWords();
  return (
    <div className="aui-composer-action-wrapper relative flex items-center justify-between">
      <div className="aui-composer-action-start flex items-center gap-1.5">
        {composerStart}
        <AuiIf condition={s => s.thread.capabilities.attachments}>
          <ComposerAddAttachment />
        </AuiIf>
      </div>
      <div className="flex items-center gap-1.5">
        <AuiIf condition={s => s.thread.capabilities.dictation}>
          <Dictation />
        </AuiIf>
        {onStop && <StopButton onStop={onStop} />}
        <ComposerPrimitive.Send asChild>
          <TooltipIconButton
            tooltip={sendHint ?? words.send}
            side="top"
            type="button"
            variant="default"
            className="aui-composer-send size-7 rounded-full"
            aria-label={words.send}
          >
            <ArrowUpIcon className="aui-composer-send-icon size-4" />
          </TooltipIconButton>
        </ComposerPrimitive.Send>
      </div>
    </div>
  );
};

const AssistantMessage: FC = () => {
  const { ToolFallback, ToolGroup } = useThread().components;
  const words = useWords();
  return (
    <MessagePrimitive.Root
      data-slot="aui_assistant-message-root"
      data-role="assistant"
      aria-live={useLive()}
      className="fade-in slide-in-from-bottom-1 animate-in relative -mb-7.5 pb-7.5 duration-150 contain-content motion-reduce:animate-none"
    >
      <div data-slot="aui_assistant-message-content" className="text-foreground px-2 leading-relaxed wrap-break-word">
        <MessagePrimitive.GroupedParts groupBy={messageGroupBy}>
          {({ part, children }) => {
            switch (part.type) {
              case "group-chainOfThought":
                return <div data-slot="aui_chain-of-thought">{children}</div>;
              case "group-tool":
                return <ToolGroup group={part}>{children}</ToolGroup>;
              case "group-reasoning": {
                const running = part.status.type === "running";
                return (
                  <ReasoningRoot streaming={running} variant="ghost" data-testid="timeline-thought">
                    <ReasoningTrigger active={running} label={words.thought} />
                    <ReasoningContent aria-busy={running}>
                      <ReasoningText>{children}</ReasoningText>
                    </ReasoningContent>
                  </ReasoningRoot>
                );
              }
              case "text":
                return (
                  <div className="min-w-0 py-1" data-testid="timeline-agent">
                    <span className="sr-only">{words.agent}</span>
                    <MarkdownText />
                  </div>
                );
              case "reasoning":
                return <Reasoning {...part} />;
              case "tool-call":
                return <ToolFallback {...part} />;
              case "data":
                return part.dataRendererUI;
              default:
                return null;
            }
          }}
        </MessagePrimitive.GroupedParts>
      </div>

      <div data-slot="aui_assistant-message-footer" className="ms-2 flex min-h-7.5 items-center pt-1.5">
        <AssistantActionBar />
      </div>
    </MessagePrimitive.Root>
  );
};

const AssistantActionBar: FC = () => {
  const words = useWords();
  const visibility = useAuiState(s => (s.message.isLast ? "last" : s.message.isHovering ? "hovered" : "hidden"));
  return (
    <ActionBarPrimitive.Root
      hideWhenRunning
      className={cn(
        "aui-assistant-action-bar-root text-muted-foreground -ms-1 flex gap-1 transition-opacity duration-200 motion-reduce:transition-none",
        visibility === "last" && "animate-in fade-in motion-reduce:animate-none",
        visibility === "hidden" && "pointer-events-none opacity-0 focus-within:pointer-events-auto focus-within:opacity-100",
      )}
    >
      <ActionBarPrimitive.Copy asChild>
        <TooltipIconButton tooltip={words.copy}>
          <AuiIf condition={s => s.message.isCopied}>
            <CheckIcon className="animate-in zoom-in-50 fade-in duration-200 ease-out motion-reduce:animate-none" />
          </AuiIf>
          <AuiIf condition={s => !s.message.isCopied}>
            <CopyIcon className="animate-in zoom-in-75 fade-in duration-150 motion-reduce:animate-none" />
          </AuiIf>
        </TooltipIconButton>
      </ActionBarPrimitive.Copy>
    </ActionBarPrimitive.Root>
  );
};

/** The person's turn: their images as assistant-ui's attachments over their words in a bubble; what came in from elsewhere (a data part) draws itself, without one. */
const UserMessage: FC = () => {
  const words = useWords();
  const said = useAuiState(s => s.message.parts.some(p => p.type === "text"));
  return (
    <MessagePrimitive.Root
      data-slot="aui_user-message-root"
      className="fade-in slide-in-from-bottom-1 animate-in grid auto-rows-auto grid-cols-[minmax(72px,1fr)_auto] content-start gap-y-2 px-2 duration-150 contain-content motion-reduce:animate-none [&:where(>*)]:col-start-2"
      data-role="user"
      aria-live={useLive()}
    >
      <UserMessageAttachments />
      {said ? (
        <div className="aui-user-message-content-wrapper relative col-start-2 min-w-0">
          <div
            data-testid="timeline-user"
            className="aui-user-message-content bg-bubble text-bubble-foreground rounded-(--composer-radius) px-4 py-2 wrap-break-word"
          >
            <span className="sr-only">{words.you}</span>
            <MessagePrimitive.Parts components={{ Text: UserText }} />
          </div>
        </div>
      ) : (
        <div className="col-span-full col-start-1 min-w-0 empty:hidden">
          <MessagePrimitive.Parts />
        </div>
      )}
    </MessagePrimitive.Root>
  );
};

const UserText: FC<{ text: string }> = ({ text }) => <p className="text-[15px] leading-relaxed whitespace-pre-wrap wrap-anywhere">{text}</p>;
