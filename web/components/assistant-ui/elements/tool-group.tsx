"use client";

// assistant-ui's ready-made group of tool calls (registry: tool-group), cut to the one look this app uses, its label given.
import { LoaderIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Disclosure, DisclosureContent, DisclosureTrigger } from "./disclosure";

/** A run of tool calls. */
export function ToolGroupRoot(props: ComponentProps<typeof Disclosure>) {
  return <Disclosure data-slot="tool-group-root" {...props} />;
}

/** The run's one line. */
export function ToolGroupTrigger({ active, label }: { active: boolean; label: ReactNode }) {
  return (
    <DisclosureTrigger data-slot="tool-group-trigger">
      <span className={cn("inline-block min-w-0 text-start text-xs leading-none wrap-anywhere", active && "shimmer motion-reduce:animate-none")}>{label}</span>
      {active && <LoaderIcon className="size-3 animate-spin [animation-duration:0.6s] motion-reduce:animate-none" />}
    </DisclosureTrigger>
  );
}

/** The run's calls, once open. */
export function ToolGroupContent({ children }: { children: ReactNode }) {
  return (
    <DisclosureContent data-slot="tool-group-content">
      <div className="mt-1 flex flex-col gap-1">{children}</div>
    </DisclosureContent>
  );
}
