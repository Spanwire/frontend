"use client";

// assistant-ui's ready-made icon button with its tooltip (registry: tooltip-icon-button).
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** An icon button that says what it does, on hover and to a screen reader. */
export function TooltipIconButton({
  children,
  tooltip,
  side = "bottom",
  className,
  ...props
}: ComponentProps<typeof Button> & { tooltip: string; side?: "top" | "bottom" }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" {...props} className={cn("size-6 p-1 active:scale-90", className)}>
            {children}
            <span className="sr-only">{tooltip}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side={side}>{tooltip}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
