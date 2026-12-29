// The copies of assistant-ui's ready-made components (web#154): what a message's markdown draws, what of it may load by itself, the
// conversation's thinking, tool calls and images, and a streaming thought that keeps its newest words in view.
import { AssistantRuntimeProvider, useExternalStoreRuntime, type ThreadMessageLike } from "@assistant-ui/react";
import { createElement, type ComponentProps, type ComponentType, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionThread } from "@/app/sessions/[station]/[session]/SessionThread";
import { stepName, toolParts } from "@/app/sessions/[station]/[session]/ToolSteps";
import { MARKDOWN_COMPONENTS } from "@/components/assistant-ui/elements/markdown-components";
import { pinToBottom, ReasoningContent, ReasoningRoot, ReasoningText, ReasoningTrigger } from "@/components/assistant-ui/elements/reasoning";
import { ToolFallbackContent, ToolFallbackResult, ToolFallbackRoot } from "@/components/assistant-ui/elements/tool-fallback";
import { nextFocusable, ThreadHistorySkeleton } from "@/components/assistant-ui/elements/thread.aui";
import { hostOf, isLocal } from "@/components/assistant-ui/utils/href";
import type { DrivenView } from "@/client/types";
import { copyFor } from "@/components/copy";

const COPY = copyFor("en").session;
const IMAGE = "data:image/png;base64,QUJD";
const SCRIPT = "javascript:alert(1)";
const CAT = "a cat";
const html = (type: unknown, props: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(type as ComponentType<Record<string, unknown>>, props));

describe("what a message may load by itself", () => {
  it("is what asks no other host", () => {
    expect([IMAGE, "blob:x", "/a.png", "a.png"].map(isLocal)).toEqual([true, true, true, true]);
    expect(["https://example.com/a.png", "//example.com/a.png", "/\\example.com/a", SCRIPT, " "].map(isLocal)).toEqual(Array(5).fill(false));
  });

  it("names the host of the rest, when a browser would fetch it", () => {
    expect(hostOf("https://www.example.com/a.png")).toBe("example.com");
    expect(hostOf("//example.org/a.png")).toBe("example.org");
    expect([hostOf(SCRIPT), hostOf("/a.png")]).toEqual([undefined, undefined]);
  });
});

describe("a message's markdown", () => {
  const parts = MARKDOWN_COMPONENTS as unknown as Record<string, unknown>;

  it("draws each element as its own tag", () => {
    for (const tag of ["h1", "h2", "h3", "h4", "h5", "h6", "p", "blockquote", "ul", "ol", "li", "strong", "sup", "pre", "th", "td", "tr"]) {
      expect(html(parts[tag], { children: "said" })).toMatch(new RegExp(`^<${tag} class="[^"]+">said</${tag}>$`));
    }
    expect(html(parts.hr)).toMatch(/^<hr /);
    expect(html(parts.table)).toContain("<table ");
    expect(html(parts.code, { children: "ls" })).toContain(">ls</code>");
  });

  it("opens a link in a tab of its own", () => {
    expect(html(parts.a, { href: "https://example.com", children: "there" })).toContain('target="_blank" rel="noreferrer noopener"');
  });

  it("asks before it loads another host's image", () => {
    const far = html(parts.img, { src: "https://example.com/a.png", alt: CAT });
    expect(far).toContain("Load from example.com");
    expect(far).not.toContain("<img");
    expect(html(parts.img, { src: IMAGE, alt: CAT })).toContain(`src="${IMAGE}"`);
    expect(html(parts.img, { src: SCRIPT, alt: CAT })).toBe(`<span>${CAT}</span>`);
  });

  it("heads a code block with its language and a copy button", () => {
    const head = html(parts.CodeHeader, { language: "sh", code: "ls" });
    expect(head).toContain(">sh</span>");
    expect(head).toContain(">Copy</span>");
  });
});

/** A session's page with these messages in its conversation. */
function page(messages: ThreadMessageLike[]) {
  const session = { stationOnline: true, status: "idle", station: "devbox", allowSlashCommands: true } as unknown as DrivenView;
  const empty = { header: null, above: null, panels: null, footer: null, instead: undefined, settings: null, onStop: undefined, onBlocked: () => {} };
  const props = { ...empty, session, maxText: 100, live: "live", t: COPY };
  function useHost({ children }: { children?: ReactNode }) {
    const runtime = useExternalStoreRuntime<ThreadMessageLike>({ messages, convertMessage: m => m, onNew: async () => {} });
    return createElement(AssistantRuntimeProvider, { runtime } as ComponentProps<typeof AssistantRuntimeProvider>, children);
  }
  return renderToStaticMarkup(createElement(useHost, null, createElement(SessionThread, props)));
}

const TOOL = { kind: "tool", key: "tool-1", title: "ls", toolKind: "execute", name: "Bash", status: "failed", files: [], diffs: [], output: "no" };

describe("the conversation", () => {
  it("draws what was said, the thinking and the run of tool calls", () => {
    const call = { type: "tool-call", toolCallId: "tool-1", toolName: "Bash", args: {}, artifact: TOOL } as const;
    const drawn = page([
      {
        role: "user",
        content: [{ type: "text", text: "List them." }],
        attachments: [{ id: "a", type: "image", name: "a.png", status: { type: "complete" }, content: [{ type: "image", image: IMAGE }] }],
      },
      { role: "assistant", content: [{ type: "reasoning", text: "Which?" }, call, { type: "text", text: "**Two** files." }] },
    ]);
    expect(drawn).toContain("List them.");
    for (const id of ["timeline-user", "timeline-image", "timeline-thought", "tool-steps", "timeline-agent"]) {
      expect(drawn).toContain(`data-testid="${id}"`);
    }
  });

  it("says a tool call's name and how it went, folded away", () => {
    const step = toolParts(COPY).ToolFallback;
    const row = html(step, { artifact: TOOL });
    expect(row).toContain('data-testid="tool-call" data-status="failed"');
    expect(row).toContain("ls");
    expect(html(step, { artifact: { ...TOOL, status: "pending" } })).toContain("animate-spin");
    expect(html(step, { artifact: { ...TOOL, status: "completed" } })).not.toContain("animate-spin");
    expect(stepName({ ...TOOL, title: "", name: "" } as never, COPY)).toBeTruthy();
  });

  it("shows a call's result and a streaming thought's text once open", () => {
    const result = createElement(ToolFallbackContent, null, createElement(ToolFallbackResult, { result: "two files" }));
    expect(renderToStaticMarkup(createElement(ToolFallbackRoot, { defaultOpen: true, streaming: true }, result))).toContain("two files");
    const trigger = createElement(ReasoningTrigger, { active: true, label: "Thinking" });
    const content = createElement(ReasoningContent, null, createElement(ReasoningText, null, "Which?"));
    const thought = renderToStaticMarkup(createElement(ReasoningRoot, { streaming: true }, trigger, content));
    expect(thought).toContain("Which?");
    expect(thought).toContain("shimmer");
  });
});

describe("a thought being written", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps its newest words in view until the reader scrolls up", () => {
    let grown = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(pin: () => void) {
          grown = pin;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    let scrolled = () => {};
    const box = {
      scrollTop: 0,
      scrollHeight: 300,
      clientHeight: 100,
      addEventListener: (_type: string, listener: () => void) => (scrolled = listener),
      removeEventListener: vi.fn(),
    };
    const stop = pinToBottom(box as unknown as HTMLElement, {} as Element);
    expect(box.scrollTop).toBe(300);
    box.scrollTop = 200;
    scrolled();
    box.scrollTop = 50;
    scrolled();
    grown();
    expect(box.scrollTop).toBe(50);
    box.scrollTop = 200;
    scrolled();
    box.scrollHeight = 400;
    grown();
    expect(box.scrollTop).toBe(400);
    stop();
    expect(disconnect).toHaveBeenCalled();
  });
});

describe("the thread while older turns load", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("stands in for a conversation being fetched", () => {
    expect(html(ThreadHistorySkeleton)).toContain("<output ");
  });

  it("finds the control a keyboard user continues from once the load button is gone", () => {
    class Control {
      nextElementSibling: Control | null = null;
      constructor(
        private focusable: boolean,
        private inside: Control | null = null,
      ) {}
      matches() {
        return this.focusable;
      }
      querySelector() {
        return this.inside;
      }
    }
    vi.stubGlobal("HTMLElement", Control);
    const start = new Control(false);
    const button = new Control(true);
    const list = new Control(false, button);
    start.nextElementSibling = new Control(false);
    start.nextElementSibling.nextElementSibling = list;
    expect(nextFocusable(start as unknown as Element)).toBe(button);
    expect(nextFocusable(button as unknown as Element)).toBeNull();
  });
});
