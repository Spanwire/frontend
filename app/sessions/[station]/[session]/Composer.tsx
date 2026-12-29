// What a driven session's composer has beyond assistant-ui's ready-made one (#222, #239, #268; web#154), put into its slots: the + with the
// mode and model, the Return keys (Return sends, Shift+Return and ⌘+Return, Ctrl+Return off the Mac, make a new line; on a touch device
// without a hardware keyboard Return is a new line, components/composer-keys.ts), and the notes under it: why a slash command or too large a
// prompt isn't sent, why dictation stopped, and that nothing goes in while the station is offline. Where the session's agent takes images
// (#299), an image that can't be added is said, and how many there are is read out.
import { useAui, useAuiEvent, useAuiState, type ComposerPrimitive } from "@assistant-ui/react";
import { useEffect, type ComponentProps, type ReactNode } from "react";
import type { DrivenView } from "@/client/types";
import { useReturnKeys, useTouchOnly } from "@/components/composer-keys";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isSlashCommand } from "@/lib/slash";
import type { SessionCopy } from "./copy";
import { imagesOf } from "./image-attachments";
import { isTooLarge, promptOf } from "./prompt";
import { isWorking } from "./use-session-thread";

/** The notes under the composer, which describe the field. */
const NOTES = "composer-notes";

/** The + at the start of the action row: the session's mode and model. The shared popover has no padding (the bell lays its rows edge to edge), so this one pads its own. */
export function PlusMenu({ settings, t }: { settings: ReactNode; t: SessionCopy }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="size-7 rounded-full" aria-label={t.settings}>
          <Icon icon={ACTION_ICONS.add} className="self-center! transform-none!" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-64 p-3.5">
        {settings}
      </PopoverContent>
    </Popover>
  );
}

/**
 * The field's props. It doesn't take the focus by itself (on a phone that opens the keyboard), and its keys are the app's: the form is
 * sent, so a prompt goes into a running turn too (the station queues it there).
 */
export function useInputProps(session: DrivenView, maxText: number, t: SessionCopy): ComponentProps<typeof ComposerPrimitive.Input> {
  const touch = useTouchOnly();
  let placeholder = t.composerPlaceholder;
  if (isWorking(session)) {
    placeholder = t.queuePlaceholder;
  }
  return {
    id: "composer-text",
    maxLength: maxText,
    placeholder,
    autoFocus: false,
    unstable_focusOnRunStart: false,
    unstable_focusOnScrollToBottom: false,
    unstable_focusOnThreadSwitched: false,
    submitMode: "none",
    enterKeyHint: touch ? "enter" : "send",
    "aria-describedby": NOTES,
    ...useReturnKeys(),
  };
}

/** An image that can't be added is said, and doesn't stay; how many were added is read out as it changes. */
function ImageNotes({ t }: { t: SessionCopy }) {
  const aui = useAui();
  const say = useToast();
  const count = useAuiState(s => s.composer.attachments.length);
  useAuiEvent("composer.attachmentAddError", e => {
    say(false, e.reason === "not-accepted" ? t.imageWrongType : t.imageUnreadable);
    if (e.attachmentId) {
      aui.composer.attachment({ id: e.attachmentId }).remove();
    }
  });
  const said = count === 1 ? t.oneImage : fill(t.manyImages, { n: String(count) });
  return (
    <p className="sr-only" aria-live="polite">
      {count > 0 && said}
    </p>
  );
}

/** Why dictation last stopped on an error, as the browser's code ("not-allowed" when the microphone is refused). */
function DictationNote({ t }: { t: SessionCopy }) {
  const end = useAuiState(s => s.composer.lastDictationEnd);
  if (end?.reason !== "error") {
    return null;
  }
  const reason = end.error?.code ?? end.error?.message ?? "";
  return <p className="px-3 text-[12px] text-destructive">{fill(t.dictationFailed, { reason })}</p>;
}

/** Why the draft isn't sent: a slash command off on the machine or in the station's settings, or too large a prompt. */
function useRefusal(session: DrivenView, t: SessionCopy): string | null {
  const text = useAuiState(s => s.composer.text);
  const attachments = useAuiState(s => s.composer.attachments);
  if (!session.allowSlashCommands && isSlashCommand(text)) {
    return session.slashCommandsOffOnMachine ? t.slashRefusedMachine : t.slashRefused;
  }
  return isTooLarge(promptOf(text.trim(), imagesOf(attachments).urls)) ? t.promptTooLarge : null;
}

type NotesProps = { session: DrivenView; onBlocked: (blocked: boolean) => void; t: SessionCopy };

/** Under the composer. `onBlocked` hears whether the draft can't be sent, so that nothing sends it. */
export function ComposerNotes({ session, onBlocked, t }: NotesProps) {
  const refusal = useRefusal(session, t);
  useEffect(() => onBlocked(refusal !== null), [refusal, onBlocked]);
  return (
    <div id={NOTES} className="grid gap-1.5 empty:hidden">
      <ImageNotes t={t} />
      {refusal && <p className="px-3 text-sm text-destructive">{refusal}</p>}
      <DictationNote t={t} />
      {!session.stationOnline && <p className="px-3 text-[12px] text-muted-foreground">{fill(t.composerOffline, { station: session.station })}</p>}
    </div>
  );
}
