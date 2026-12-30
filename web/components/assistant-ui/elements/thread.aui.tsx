// assistant-ui's ready-made thread (registry: thread), copied here and ours. What this app changed: the words come from ../words; the page
// has slots (header, aside, above, footer, a composer of its own, what starts the action row, notes, the input's props, a stop button next
// to send); and what nothing here can do is taken out (editing, reloading, branches, feedback, voice, suggestions, files).
import { Composer } from "@/components/assistant-ui/elements/composer.aui";
import { AssistantMessage, UserMessage } from "@/components/assistant-ui/elements/messages.aui";
import { TooltipIconButton } from "@/components/assistant-ui/elements/tooltip-icon-button";
import { useWords } from "@/components/assistant-ui/words";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { AuiIf, type AssistantState, ThreadPrimitive, useAuiState } from "@assistant-ui/react";
import { ArrowDownIcon } from "lucide-react";
import { useLayoutEffect, useRef, type FC, type PropsWithChildren } from "react";
import { THREAD, useThread, type ThreadProps } from "./thread-context";

export type { ThreadComponents, ThreadGroupPart, ThreadProps } from "./thread-context";

// A switched thread that is still fetching its history: skeleton, not welcome.
const isHistoryLoadingView = (s: AssistantState) => s.thread.messages.length === 0 && s.thread.isLoading && !s.thread.isDisabled && !s.threads.isLoading;

const isWelcomeView = (s: AssistantState) => s.thread.messages.length === 0 && !s.thread.isLoading;

/** What stands for a conversation still being fetched. */
export const ThreadHistorySkeleton: FC = () => (
  <output
    data-slot="aui_thread-history-skeleton"
    className="animate-in fade-in fill-mode-both flex flex-col gap-y-6 [animation-delay:150ms] [animation-duration:200ms]"
  >
    <span className="sr-only">{useWords().loading}</span>
    <Skeleton className="ml-auto h-9 w-2/5 rounded-xl motion-reduce:animate-none" />
    <div className="flex flex-col gap-y-2">
      <Skeleton className="h-4 w-11/12 motion-reduce:animate-none" />
      <Skeleton className="h-4 w-4/5 motion-reduce:animate-none" />
      <Skeleton className="h-4 w-3/5 motion-reduce:animate-none" />
    </div>
  </output>
);

/** The thread: the conversation and, at its foot, the composer. */
export const Thread: FC<ThreadProps> = props => (
  <THREAD.Provider value={props}>
    <ThreadRoot />
  </THREAD.Provider>
);

const ThreadRoot: FC = () => {
  const { header, aside, footer, composer } = useThread();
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
          <Conversation>
            <ThreadPrimitive.ViewportFooter className="aui-thread-viewport-footer bg-background sticky bottom-0 z-10 mt-auto flex flex-col gap-2 overflow-visible rounded-t-(--composer-radius) pt-2 pb-3">
              <ThreadScrollToBottom />
              {footer}
              {composer ?? <Composer />}
            </ThreadPrimitive.ViewportFooter>
          </Conversation>
          {aside}
        </div>
      </ThreadPrimitive.Viewport>
    </ThreadPrimitive.Root>
  );
};

/** The column of messages, and what stands at its foot. */
const Conversation: FC<PropsWithChildren> = ({ children }) => {
  const { components, above } = useThread();
  const words = useWords();
  return (
    <section aria-label={words.conversation} className="mx-auto flex w-full max-w-(--thread-max-width) min-w-0 grow flex-col">
      {above}
      <AuiIf condition={isWelcomeView}>
        <components.Welcome />
      </AuiIf>
      <AuiIf condition={isHistoryLoadingView}>
        <ThreadHistorySkeleton />
      </AuiIf>

      <ThreadLoadEarlier />

      <div data-slot="aui_message-group" className="mb-8 flex flex-col gap-y-6 empty:hidden">
        <ThreadPrimitive.Messages>{() => <ThreadMessage />}</ThreadPrimitive.Messages>
      </div>
      {children}
    </section>
  );
};

const ThreadMessage: FC = () => {
  const user = useAuiState(s => s.message.role === "user");
  if (user) {
    return <UserMessage />;
  }
  return <AssistantMessage />;
};

const FOCUSABLE_SELECTOR = "a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1']):not([disabled])";

/** The next control after `start` in tab order among its later siblings. */
export const nextFocusable = (start: Element) => {
  for (let element = start.nextElementSibling; element; element = element.nextElementSibling) {
    const target = element.matches(FOCUSABLE_SELECTOR) ? element : element.querySelector(FOCUSABLE_SELECTOR);
    if (target instanceof HTMLElement) {
      return target;
    }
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
    if (visible || !focused || focused.isConnected || !slot) {
      return;
    }
    focusedRef.current = null;
    const active = document.activeElement;
    if (active && active !== document.body) {
      return;
    }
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
      <output className="sr-only">{loading && words.loadingEarlier}</output>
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
