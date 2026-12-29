"use client";

// assistant-ui's ready-made tool call (registry: tool-fallback), cut to the parts this app composes: the root, the trigger (its label
// given, in the app's language), the content and the result. Approvals are not asked for here ("Needs you" does that).
import type { ToolCallMessagePartStatus } from "@assistant-ui/react";
import { AlertCircleIcon, CheckIcon, LoaderIcon, XCircleIcon } from "lucide-react";
import { createElement, type ComponentProps, type ElementType, type ReactNode } from "react";
import { useWords } from "@/components/assistant-ui/words";
import { cn } from "@/lib/utils";
import { Disclosure, DisclosureContent, DisclosureTrigger } from "./disclosure";

const STATUS_ICONS: Record<ToolCallMessagePartStatus["type"], ElementType> = {
  running: LoaderIcon,
  complete: CheckIcon,
  incomplete: XCircleIcon,
  "requires-action": AlertCircleIcon,
};

/** One tool call. */
export function ToolFallbackRoot({ className, ...props }: ComponentProps<typeof Disclosure>) {
  return <Disclosure data-slot="tool-fallback-root" className={className} {...props} />;
}

/** The call's line: its status as an icon, and what it is. */
export function ToolFallbackTrigger({ label, status }: { label: ReactNode; status: ToolCallMessagePartStatus["type"] }) {
  const running = status === "running";
  return (
    <DisclosureTrigger data-slot="tool-fallback-trigger">
      {createElement(STATUS_ICONS[status], {
        className: cn("size-4 shrink-0", running && "animate-spin [animation-duration:0.6s] motion-reduce:animate-none"),
      })}
      <span className={cn("inline-block min-w-0 text-start leading-none wrap-anywhere", running && "shimmer motion-reduce:animate-none")}>{label}</span>
    </DisclosureTrigger>
  );
}

/** What the call did, once open. */
export function ToolFallbackContent({ children }: { children: ReactNode }) {
  return (
    <DisclosureContent data-slot="tool-fallback-content">
      <div className="flex flex-col gap-2 ps-6 pt-1 pb-2">{children}</div>
    </DisclosureContent>
  );
}

/** What the call returned. */
export function ToolFallbackResult({ result }: { result: string }) {
  const words = useWords();
  return (
    <div data-slot="tool-fallback-result">
      <p className="text-muted-foreground text-xs font-medium">{words.result}</p>
      <pre className="bg-muted/50 text-foreground/90 mt-1 max-h-80 overflow-auto rounded-md p-2.5 text-xs break-words whitespace-pre-wrap">{result}</pre>
    </div>
  );
}
