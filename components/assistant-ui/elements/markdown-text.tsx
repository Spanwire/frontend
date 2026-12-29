"use client";

// assistant-ui's ready-made markdown for a message's text (registry: markdown-text); how each element looks is in markdown-components.
import "@assistant-ui/react-markdown/styles/dot.css";

import { MarkdownTextPrimitive } from "@assistant-ui/react-markdown";
import remarkGfm from "remark-gfm";
import { MARKDOWN_COMPONENTS } from "./markdown-components";

/** The text part being drawn, as markdown. */
export function MarkdownText() {
  return <MarkdownTextPrimitive remarkPlugins={[remarkGfm]} className="aui-md" components={MARKDOWN_COMPONENTS} defer />;
}
