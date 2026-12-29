"use client";

// assistant-ui's ready-made attachments (registry: attachment), cut to images: the tiles over the composer and over a sent message, each
// opening to a preview, and the button that adds one.
import { AttachmentPrimitive, ComposerPrimitive, MessagePrimitive, useAui, useAuiState } from "@assistant-ui/react";
import { FileText, ImagePlusIcon, Loader2Icon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { TooltipIconButton } from "@/components/assistant-ui/elements/tooltip-icon-button";
import { useAttachmentSrc } from "@/components/assistant-ui/use-attachment-src";
import { useWords } from "@/components/assistant-ui/words";
import { fill } from "@/components/fill";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const TILE =
  "bg-muted focus-visible:ring-ring/50 relative flex size-14 items-center justify-center overflow-hidden rounded-[calc(var(--composer-radius,1rem)-var(--composer-padding,8px))] outline-none focus-visible:ring-1";

/** What is in a tile: the picture, or a file's icon while there is none, under a spinner while it is prepared. */
function TileContent({ src }: { src: string | undefined }) {
  // Not ready on a submission means still being prepared, whether or not the adapter says so.
  const uploading = useAuiState(
    s => s.attachment.status.type === "running" || (s.optional.message?.submission !== undefined && s.attachment.status.type !== "complete"),
  );
  return (
    <>
      {src && <img src={src} alt="" className="size-full object-cover" />}
      {!src && <FileText className="text-muted-foreground/80 size-6 stroke-[1.5]" />}
      {uploading && (
        <span aria-hidden="true" className="bg-background/60 absolute inset-0 flex items-center justify-center">
          <Loader2Icon className="text-muted-foreground size-4 animate-spin" />
        </span>
      )}
    </>
  );
}

/** A tile that opens to its picture. */
function Preview({ src, label }: { src: string; label: string }) {
  const words = useWords();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <TooltipTrigger asChild>
          <button type="button" aria-label={label} className={cn(TILE, "cursor-zoom-in active:scale-[0.96]")}>
            <TileContent src={src} />
          </button>
        </TooltipTrigger>
      </DialogTrigger>
      <DialogContent closeLabel={words.close} className="p-2 pt-12 sm:max-w-3xl">
        <DialogTitle className="sr-only">{label}</DialogTitle>
        <img src={src} alt={label} className="mx-auto h-auto max-h-[80dvh] w-auto max-w-full rounded-sm object-contain" />
      </DialogContent>
    </Dialog>
  );
}

/** Takes an image out of the composer. */
function Remove() {
  const words = useWords();
  const name = useAuiState(s => s.attachment.name);
  return (
    <AttachmentPrimitive.Remove asChild>
      <TooltipIconButton
        tooltip={fill(words.removeImage, { name })}
        // The thumbnail goes with the button: the field takes the focus back.
        onClick={() => document.getElementById("composer-text")?.focus()}
        className="absolute end-1 top-1 size-5 rounded-full bg-black/50! text-white after:absolute after:-inset-1.5 after:rounded-full hover:bg-black/70! hover:text-white!"
        side="top"
      >
        <XIcon className="size-3 stroke-[2.5]" />
      </TooltipIconButton>
    </AttachmentPrimitive.Remove>
  );
}

/** One image, in the composer or on a sent message. */
function Attachment() {
  const words = useWords();
  const composing = useAui().attachment.source !== "message";
  const src = useAttachmentSrc();
  const name = useAuiState(s => s.attachment.name);
  // What was sent has no file name of its own any more.
  let label = words.sentImage;
  let caption: ReactNode = words.sentImage;
  if (composing) {
    label = fill(words.previewImage, { name });
    caption = <AttachmentPrimitive.Name />;
  }
  return (
    <TooltipProvider>
      <Tooltip>
        <AttachmentPrimitive.Root
          data-testid={composing ? "composer-image" : "timeline-image"}
          className={cn("relative", !composing && "only:*:first:size-24")}
        >
          {src && <Preview src={src} label={label} />}
          {!src && (
            <TooltipTrigger asChild>
              <span className={TILE}>
                <TileContent src={src} />
              </span>
            </TooltipTrigger>
          )}
          {composing && <Remove />}
        </AttachmentPrimitive.Root>
        <TooltipContent side="top">{caption}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/** A sent message's images. */
export function UserMessageAttachments() {
  return (
    <div className="col-span-full col-start-1 row-start-1 flex w-full flex-row flex-wrap justify-end gap-2 empty:hidden">
      <MessagePrimitive.Attachments>{() => <Attachment />}</MessagePrimitive.Attachments>
    </div>
  );
}

/** The images about to be sent. */
export function ComposerAttachments() {
  return (
    <div className="flex w-full flex-row items-center gap-2 overflow-x-auto empty:hidden">
      <ComposerPrimitive.Attachments>{() => <Attachment />}</ComposerPrimitive.Attachments>
    </div>
  );
}

/** Adds images. */
export function ComposerAddAttachment() {
  const words = useWords();
  return (
    <ComposerPrimitive.AddAttachment asChild>
      <TooltipIconButton
        tooltip={words.addImages}
        side="top"
        aria-label={words.addImages}
        className="text-muted-foreground hover:text-foreground hover:bg-muted-foreground/15 size-7 rounded-full"
      >
        <ImagePlusIcon className="size-4" />
      </TooltipIconButton>
    </ComposerPrimitive.AddAttachment>
  );
}
