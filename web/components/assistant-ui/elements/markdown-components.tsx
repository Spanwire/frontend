"use client";

// How assistant-ui's ready-made markdown draws each element (registry: markdown-text).
import { memoizeMarkdownComponents, useIsMarkdownCodeBlock, type CodeHeaderProps } from "@assistant-ui/react-markdown";
import { ImageIcon } from "lucide-react";
import { ACTION_ICONS } from "@/components/icons";
import { createElement, useState, type ComponentProps } from "react";
import { TooltipIconButton } from "@/components/assistant-ui/elements/tooltip-icon-button";
import { useCopyToClipboard } from "@/components/assistant-ui/use-copy-to-clipboard";
import { useWords } from "@/components/assistant-ui/words";
import { fill } from "@/components/fill";
import { cn } from "@/lib/utils";
import { hostOf, isLocal } from "../utils/href";

/** An element that is only its own tag with classes. */
function styled(tag: string, classes: string) {
  return function styledElement({ className, ...props }: { className?: string | undefined }) {
    return createElement(tag, { ...props, className: cn(classes, className) });
  };
}

/** A code block's language, and its copy button. */
function CodeHeader({ language, code }: CodeHeaderProps) {
  const words = useWords();
  const { isCopied, copyToClipboard } = useCopyToClipboard();
  return (
    <div className="border-border/50 bg-muted/50 mt-3 flex items-center justify-between rounded-t-xl border border-b-0 px-3.5 py-1.5 text-xs">
      <span className="text-muted-foreground font-medium lowercase">{language}</span>
      <TooltipIconButton tooltip={words.copy} onClick={() => copyToClipboard(code)}>
        {!isCopied && <ACTION_ICONS.copy />}
        {isCopied && <ACTION_ICONS.copied />}
      </TooltipIconButton>
    </div>
  );
}

/** An image: one from another host waits for a click, since its address comes from the model. */
function MarkdownImage({ className, src, alt, ...props }: ComponentProps<"img">) {
  const words = useWords();
  const [approved, setApproved] = useState<string>();
  const url = typeof src === "string" ? src : "";
  if (approved === url || isLocal(url)) {
    return <img {...props} src={url} alt={alt ?? ""} referrerPolicy="no-referrer" className={cn("max-w-full rounded-lg", className)} />;
  }
  const host = hostOf(url);
  if (!host) {
    return <span>{alt}</span>;
  }
  return (
    <button
      type="button"
      onClick={event => {
        event.preventDefault();
        setApproved(url);
      }}
      className="border-border/60 text-muted-foreground hover:bg-muted/50 inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 align-middle text-xs"
    >
      <ImageIcon aria-hidden className="size-3.5 shrink-0" />
      <span className="truncate">{alt}</span>
      <span className="shrink-0 opacity-70">· {fill(words.loadImage, { host })}</span>
    </button>
  );
}

/** Code, inline or in a block. */
function MarkdownCode({ className, ...props }: ComponentProps<"code">) {
  const block = useIsMarkdownCodeBlock();
  return <code className={cn(!block && "bg-muted rounded-md px-1.5 py-0.5 font-mono text-[0.85em]", className)} {...props} />;
}

/** A link opens a tab of its own, without handing over the page. */
function MarkdownLink({ className, children, ...props }: ComponentProps<"a">) {
  return (
    <a {...props} target="_blank" rel="noreferrer noopener" className={cn("text-primary hover:text-primary/80 underline underline-offset-2", className)}>
      {children}
    </a>
  );
}

/** A table scrolls sideways in its own box. */
function MarkdownTable(props: ComponentProps<"table">) {
  return <div className="my-3 overflow-x-auto">{styled("table", "w-full border-separate border-spacing-0")(props)}</div>;
}

const HEADING = "scroll-m-20 first:mt-0 last:mb-0";
const CELL = "px-3 py-1.5 text-start [[align=center]]:text-center [[align=right]]:text-right";

/** Each element of a message's markdown. */
export const MARKDOWN_COMPONENTS = memoizeMarkdownComponents({
  h1: styled("h1", `${HEADING} mt-5 mb-2 text-xl font-semibold`),
  h2: styled("h2", `${HEADING} mt-5 mb-2 text-lg font-semibold`),
  h3: styled("h3", `${HEADING} mt-4 mb-1.5 text-base font-semibold`),
  h4: styled("h4", `${HEADING} mt-3.5 mb-1 text-base font-medium`),
  h5: styled("h5", `${HEADING} mt-3 mb-1 text-sm font-semibold`),
  h6: styled("h6", `${HEADING} mt-3 mb-1 text-sm font-medium`),
  p: styled("p", "my-3 leading-relaxed first:mt-0 last:mb-0"),
  a: MarkdownLink,
  blockquote: styled("blockquote", "border-muted-foreground/30 text-muted-foreground my-3 border-s-2 ps-4"),
  ul: styled("ul", "marker:text-muted-foreground my-3 ms-5 list-disc [&>li]:mt-1"),
  ol: styled("ol", "marker:text-muted-foreground my-3 ms-5 list-decimal [&>li]:mt-1"),
  hr: styled("hr", "border-muted-foreground/20 my-3"),
  table: MarkdownTable,
  th: styled("th", `${CELL} bg-muted font-medium first:rounded-ss-lg last:rounded-se-lg`),
  td: styled("td", `${CELL} border-muted-foreground/20 border-s border-b last:border-e`),
  tr: styled("tr", "m-0 border-b p-0 first:border-t [&:last-child>td:first-child]:rounded-es-lg [&:last-child>td:last-child]:rounded-ee-lg"),
  li: styled("li", "leading-relaxed"),
  strong: styled("strong", "font-semibold"),
  sup: styled("sup", "[&>a]:text-xs [&>a]:no-underline"),
  pre: styled("pre", "border-border/50 bg-muted/30 overflow-x-auto rounded-t-none rounded-b-xl border border-t-0 p-3.5 text-[13px] leading-relaxed"),
  img: MarkdownImage,
  code: MarkdownCode,
  CodeHeader,
});
