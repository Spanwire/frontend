"use client";

// What assistant-ui's ready-made reasoning, tool group and tool call each do (registry: reasoning, tool-group, tool-fallback), in one
// place: a disclosure that holds the thread's scroll still while it opens and closes, its chevron, and its animated content.
import { useScrollLock } from "@assistant-ui/react";
import { ACTION_ICONS } from "@/components/icons";
import { Collapsible } from "radix-ui";
import { createContext, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { cn } from "@/lib/utils";

const ANIMATION_DURATION = 200;

/** Whether the disclosure around is open on something that is still being written: its content follows the newest of it. */
export const PREVIEW = createContext(false);

/** What opens and closes: closed until opened, and held open while `streaming` unless the person has closed it. */
export function Disclosure({ streaming, className, ...props }: ComponentProps<typeof Collapsible.Root> & { streaming?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<boolean>();
  const lockScroll = useScrollLock(ref, ANIMATION_DURATION);
  const wasStreaming = useRef(streaming);
  const open = chosen ?? streaming ?? false;

  // The end of a stream closes it by itself: that moves the page too.
  useLayoutEffect(() => {
    if (wasStreaming.current !== streaming && chosen === undefined) {
      lockScroll();
    }
    wasStreaming.current = streaming;
  }, [streaming, chosen, lockScroll]);

  const change = (next: boolean) => {
    lockScroll();
    setChosen(next);
  };

  return (
    <PREVIEW value={streaming === true && open}>
      <Collapsible.Root
        ref={ref}
        open={open}
        onOpenChange={change}
        className={cn("w-full", className)}
        style={{ "--animation-duration": `${ANIMATION_DURATION}ms` } as CSSProperties}
        {...props}
      />
    </PREVIEW>
  );
}

/** The line that opens a disclosure: what it is given, then a chevron that turns. */
export function DisclosureTrigger({ className, children, ...props }: ComponentProps<typeof Collapsible.Trigger>) {
  return (
    <Collapsible.Trigger
      className={cn(
        "group/trigger text-muted-foreground hover:text-foreground flex w-fit max-w-full origin-left items-center gap-2 py-1.5 text-sm transition-[color,scale] active:scale-[0.98]",
        className,
      )}
      {...props}
    >
      {children}
      <ACTION_ICONS.collapse
        className={cn(
          "size-4 shrink-0 -rotate-90 group-data-open/trigger:rotate-0",
          "transition-transform duration-(--animation-duration) ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
        )}
      />
    </Collapsible.Trigger>
  );
}

/** What a disclosure shows once open. */
export function DisclosureContent({ className, ...props }: ComponentProps<typeof Collapsible.Content>) {
  return (
    <Collapsible.Content
      className={cn(
        "relative overflow-hidden text-sm outline-none",
        "group/collapsible-content ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:animate-none",
        "data-closed:animate-collapsible-up data-closed:fill-mode-forwards data-closed:pointer-events-none",
        "data-open:animate-collapsible-down [--tw-duration:var(--animation-duration)]",
        "motion-reduce:data-closed:animate-none motion-reduce:data-open:animate-none",
        className,
      )}
      {...props}
    />
  );
}
