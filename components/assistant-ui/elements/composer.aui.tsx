"use client";

// The ready-made thread's composer (registry: thread), with this app's slots.
import { ComposerAddAttachment, ComposerAttachments } from "@/components/assistant-ui/elements/attachment";
import { TooltipIconButton } from "@/components/assistant-ui/elements/tooltip-icon-button";
import { useWords } from "@/components/assistant-ui/words";
import { AuiIf, ComposerPrimitive, useAuiState } from "@assistant-ui/react";
import { ACTION_ICONS } from "@/components/icons";
import { useState, type FC } from "react";
import { useThread } from "./thread-context";

/** The field, its images and its buttons. */
export const Composer: FC = () => {
  const { composerNotes, inputProps } = useThread();
  const words = useWords();
  return (
    <div className="grid gap-1.5">
      <ComposerPrimitive.Root aria-label={words.composer} className="aui-composer-root relative flex w-full flex-col">
        <div
          data-slot="aui_composer-shell"
          className="border-foreground/10 focus-within:border-ring group-data-[dragging=true]/drop:border-ring flex w-full cursor-text flex-col gap-2 rounded-(--composer-radius) border bg-(--composer-bg) p-(--composer-padding) transition-[border-color] group-data-[dragging=true]/drop:border-dashed group-data-[dragging=true]/drop:bg-accent"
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
      <ACTION_ICONS.stop className="aui-composer-cancel-icon size-3.5 fill-current" />
    </TooltipIconButton>
  );
};

const Dictation: FC = () => {
  const words = useWords();
  const off = useAuiState(s => s.thread.isDisabled);
  const listening = useAuiState(s => s.composer.dictation != null);
  if (listening) {
    return (
      <ComposerPrimitive.StopDictation asChild>
        <TooltipIconButton
          tooltip={words.stopDictating}
          type="button"
          className="aui-composer-stop-dictation text-destructive size-7 rounded-full"
          aria-label={words.stopDictating}
          aria-pressed
        >
          <ACTION_ICONS.stop className="aui-composer-stop-dictation-icon size-3.5 animate-pulse fill-current motion-reduce:animate-none" />
        </TooltipIconButton>
      </ComposerPrimitive.StopDictation>
    );
  }
  return (
    <ComposerPrimitive.Dictate asChild>
      <TooltipIconButton
        tooltip={words.dictate}
        type="button"
        className="aui-composer-dictate text-muted-foreground hover:text-foreground size-7 rounded-full"
        aria-label={words.dictate}
        aria-pressed={false}
        disabled={off}
      >
        <ACTION_ICONS.dictate className="aui-composer-dictate-icon size-4" />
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
            <ACTION_ICONS.submit className="aui-composer-send-icon size-4" />
          </TooltipIconButton>
        </ComposerPrimitive.Send>
      </div>
    </div>
  );
};
