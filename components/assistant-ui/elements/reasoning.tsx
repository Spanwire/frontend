"use client";

// assistant-ui's ready-made reasoning (registry: reasoning), cut to what the thread composes: it is held open while the thinking streams,
// with the newest of it in view.
import { BrainIcon } from "lucide-react";
import { useContext, useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Disclosure, DisclosureContent, DisclosureTrigger, PREVIEW } from "./disclosure";

/** The thinking of one turn. */
export function ReasoningRoot({ className, ...props }: ComponentProps<typeof Disclosure>) {
  return <Disclosure data-slot="reasoning-root" className={cn("group/reasoning-root mb-4", className)} {...props} />;
}

/** What says that there is thinking, and opens it. */
export function ReasoningTrigger({ active, label }: { active: boolean; label: ReactNode }) {
  return (
    <DisclosureTrigger data-slot="reasoning-trigger" className="max-w-[75%]">
      <BrainIcon className="size-4 shrink-0" />
      <span className={cn("inline-block leading-none tabular-nums", active && "shimmer motion-reduce:animate-none")}>{label}</span>
    </DisclosureTrigger>
  );
}

/** The soft edge at the top or the foot of thinking that scrolls. */
function ReasoningFade({ side }: { side: "top" | "bottom" }) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 z-10 h-8 fade-in-0 animate-in animation-duration-(--animation-duration)",
        side === "top" && "top-0 bg-[linear-gradient(to_bottom,var(--color-background),transparent)]",
        side === "bottom" && "bottom-0 bg-[linear-gradient(to_top,var(--color-background),transparent)]",
      )}
    />
  );
}

/** The thinking itself, once open. */
export function ReasoningContent({ children, ...props }: ComponentProps<typeof DisclosureContent>) {
  const preview = useContext(PREVIEW);
  return (
    <DisclosureContent data-slot="reasoning-content" className="text-muted-foreground" {...props}>
      <ReasoningFade side="top" />
      {children}
      {preview && <ReasoningFade side="bottom" />}
    </DisclosureContent>
  );
}

/**
 * Keeps `box` at its foot as `content` grows, until the reader scrolls up, and again once they are back down. Returns what undoes it.
 * A pin's own scroll event can arrive after new content grew the box and read as "not at the foot": only an upward move at an unchanged
 * height is the reader's.
 */
export function pinToBottom(box: HTMLElement, content: Element): () => void {
  let pinned = true;
  let top = box.scrollTop;
  let height = box.scrollHeight;
  const pin = () => {
    if (pinned) {
      box.scrollTop = box.scrollHeight;
    }
  };
  const onScroll = () => {
    if (Math.abs(box.scrollHeight - box.scrollTop - box.clientHeight) <= 1) {
      pinned = true;
    } else if (box.scrollTop < top && box.scrollHeight === height) {
      pinned = false;
    }
    top = box.scrollTop;
    height = box.scrollHeight;
  };
  pin();
  box.addEventListener("scroll", onScroll);
  const observer = new ResizeObserver(pin);
  observer.observe(content);
  return () => {
    box.removeEventListener("scroll", onScroll);
    observer.disconnect();
  };
}

/** The thinking's text, in a box of its own that scrolls. */
export function ReasoningText({ children }: { children: ReactNode }) {
  const preview = useContext(PREVIEW);
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (preview && box.current && content.current) {
      return pinToBottom(box.current, content.current);
    }
    return undefined;
  }, [preview]);

  return (
    <div ref={box} data-slot="reasoning-text" className="relative z-0 max-h-64 overflow-y-auto ps-6 pt-2 pb-2 leading-relaxed text-pretty">
      <div ref={content} className="space-y-4">
        {children}
      </div>
    </div>
  );
}
