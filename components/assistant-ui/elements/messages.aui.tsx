"use client";

// The ready-made thread's messages (registry: thread), in this app's words.
import { UserMessageAttachments } from "@/components/assistant-ui/elements/attachment";
import { MarkdownText } from "@/components/assistant-ui/elements/markdown-text";
import { ReasoningContent, ReasoningRoot, ReasoningText, ReasoningTrigger } from "@/components/assistant-ui/elements/reasoning";
import { TooltipIconButton } from "@/components/assistant-ui/elements/tooltip-icon-button";
import { useWords } from "@/components/assistant-ui/words";
import { cn } from "@/lib/utils";
import { ActionBarPrimitive, AuiIf, groupPartByType, MessagePrimitive, useAuiState } from "@assistant-ui/react";
import { ACTION_ICONS } from "@/components/icons";
import type { FC, PropsWithChildren } from "react";
import { useThread } from "./thread-context";

/** Only the newest turn is a live region: what comes now is read out, a page of older turns loading over it isn't. */
const useLive = () => {
  const last = useAuiState(s => s.message.isLast);
  if (last) {
    return "polite";
  }
  return undefined;
};

const CHAIN = "group-chainOfThought";
const MESSAGE_GROUP_BY = groupPartByType({
  reasoning: [CHAIN, "group-reasoning"],
  "tool-call": [CHAIN, "group-tool"],
  "standalone-tool-call": [],
});

/** A turn of the session's: its thinking, tool calls and words. */
export const AssistantMessage: FC = () => {
  const { components } = useThread();
  const words = useWords();
  return (
    <MessagePrimitive.Root
      data-slot="aui_assistant-message-root"
      data-role="assistant"
      aria-live={useLive()}
      className="fade-in slide-in-from-bottom-1 animate-in relative -mb-7.5 pb-7.5 duration-150 contain-content motion-reduce:animate-none"
    >
      <div data-slot="aui_assistant-message-content" className="text-foreground px-2 leading-relaxed wrap-break-word">
        <MessagePrimitive.GroupedParts groupBy={MESSAGE_GROUP_BY}>
          {({ part, children }) => {
            switch (part.type) {
              case CHAIN:
                return <div data-slot="aui_chain-of-thought">{children}</div>;
              case "group-tool":
                return <components.ToolGroup group={part}>{children}</components.ToolGroup>;
              case "group-reasoning":
                return <Thought running={part.status.type === "running"}>{children}</Thought>;
              case "text":
                return (
                  <div className="min-w-0 py-1" data-testid="timeline-agent">
                    <span className="sr-only">{words.agent}</span>
                    <MarkdownText />
                  </div>
                );
              case "reasoning":
                return <MarkdownText />;
              case "tool-call":
                return <components.ToolFallback {...part} />;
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

/** The thinking before an answer, folded away once it is done. */
const Thought: FC<PropsWithChildren<{ running: boolean }>> = ({ running, children }) => {
  const words = useWords();
  return (
    <ReasoningRoot streaming={running} data-testid="timeline-thought">
      <ReasoningTrigger active={running} label={words.thought} />
      <ReasoningContent aria-busy={running}>
        <ReasoningText>{children}</ReasoningText>
      </ReasoningContent>
    </ReasoningRoot>
  );
};

const AssistantActionBar: FC = () => {
  const words = useWords();
  const last = useAuiState(s => s.message.isLast);
  const hovered = useAuiState(s => s.message.isHovering);
  return (
    <ActionBarPrimitive.Root
      hideWhenRunning
      className={cn(
        "aui-assistant-action-bar-root text-muted-foreground -ms-1 flex gap-1 transition-opacity duration-200 motion-reduce:transition-none",
        last && "animate-in fade-in motion-reduce:animate-none",
        !last && !hovered && "pointer-events-none opacity-0 focus-within:pointer-events-auto focus-within:opacity-100",
      )}
    >
      <ActionBarPrimitive.Copy asChild>
        <TooltipIconButton tooltip={words.copy}>
          <AuiIf condition={s => s.message.isCopied}>
            <ACTION_ICONS.copied className="animate-in zoom-in-50 fade-in duration-200 ease-out motion-reduce:animate-none" />
          </AuiIf>
          <AuiIf condition={s => !s.message.isCopied}>
            <ACTION_ICONS.copy className="animate-in zoom-in-75 fade-in duration-150 motion-reduce:animate-none" />
          </AuiIf>
        </TooltipIconButton>
      </ActionBarPrimitive.Copy>
    </ActionBarPrimitive.Root>
  );
};

/** The person's turn: their images as assistant-ui's attachments over their words in a bubble; what came in from elsewhere (a data part) draws itself, without one. */
export const UserMessage: FC = () => {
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
      {said && (
        <div className="aui-user-message-content-wrapper relative col-start-2 min-w-0">
          <div
            data-testid="timeline-user"
            className="aui-user-message-content bg-bubble text-bubble-foreground rounded-(--composer-radius) px-4 py-2 wrap-break-word"
          >
            <span className="sr-only">{words.you}</span>
            <MessagePrimitive.Parts components={{ Text: UserText }} />
          </div>
        </div>
      )}
      {!said && (
        <div className="col-span-full col-start-1 min-w-0 empty:hidden">
          <MessagePrimitive.Parts />
        </div>
      )}
    </MessagePrimitive.Root>
  );
};

const UserText: FC<{ text: string }> = ({ text }) => <p className="text-[15px] leading-relaxed whitespace-pre-wrap wrap-anywhere">{text}</p>;
