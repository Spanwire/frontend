// Prototype for Spanwire/web#153: a coordinator's page, with made-up data only. No hub, no sign-in, nothing sent anywhere:
// the chat is a local external store, the workers' conversations are nested read-only transcripts on dispatch_subagent
// tool calls (assistant-ui's multi-agent parts), and the "Needs you" answers change local state only.
"use client";

import {
  AuiConfig,
  AssistantRuntimeProvider,
  ComposerPrimitive,
  MessagePartPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  Tools,
  defineToolkit,
  useExternalStoreRuntime,
  type AppendMessage,
  type MessageStatus,
  type ReasoningMessagePartProps,
  type TextMessagePartProps,
  type ThreadAssistantMessagePart,
  type ThreadMessage,
  type ThreadMessageLike,
  type ToolCallMessagePartProps,
} from "@assistant-ui/react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { AgentPlan } from "@/components/assistant-ui/elements/agent-plan";
import { SubagentList, type SubagentItem } from "@/components/assistant-ui/elements/subagent-list";
import { cn } from "@/lib/utils";

/** A fixed time, so the fake history always reads the same. */
const at = (minute: number) => new Date(Date.UTC(2026, 11, 29, 10, minute));

function userMessage(id: string, text: string, minute: number): ThreadMessage {
  return { id, createdAt: at(minute), role: "user", content: [{ type: "text", text }], attachments: [], metadata: { custom: {} } };
}

function assistantMessage(id: string, content: readonly ThreadAssistantMessagePart[], status: MessageStatus, minute: number): ThreadMessage {
  return {
    id,
    createdAt: at(minute),
    role: "assistant",
    content,
    status,
    metadata: { unstable_state: null, unstable_annotations: [], unstable_data: [], steps: [], custom: {} },
  };
}

function toolCall(toolCallId: string, toolName: string, args: { readonly [key: string]: string | number | boolean }, extra?: { result?: unknown; isError?: boolean }) {
  return { type: "tool-call" as const, toolCallId, toolName, args, argsText: JSON.stringify(args), ...extra };
}

/** The workers, in display order: done first, so SubagentList's completedCount (counted from the front) lands on the right card. */
const WORKERS: readonly SubagentItem[] = [
  { name: "Docs sweep", model: "demo-fast" },
  { name: "Test repair", model: "demo-std" },
  { name: "Release notes", model: "demo-std" },
  { name: "API audit", model: "demo-fast" },
];

/** The workers' nested conversations, read-only: the coordinator's page answers their prompts, not the worker's copy. */
const TRANSCRIPTS: Record<string, readonly ThreadMessage[]> = {
  "Docs sweep": [
    userMessage("docs-user", "Sweep the docs for stale commands and example output. Fix what you find; report anything you are unsure about.", 12),
    assistantMessage(
      "docs-assistant",
      [
        toolCall("docs-read", "read_file", { path: "README.md" }, { result: "README.md — 214 lines" }),
        { type: "text", text: "Done: three stale commands and one outdated example fixed. One passage still names the old flag, so I left it and flagged it in the report rather than guessing." },
      ],
      { type: "complete", reason: "stop" },
      13,
    ),
  ],
  "Test repair": [
    userMessage("tests-user", "Find why the checkout suite fails on a clean install and fix the cause, not the symptom.", 12),
    assistantMessage(
      "tests-assistant",
      [
        toolCall("tests-run", "run_tests", { suite: "checkout" }),
        { type: "text", text: "The suite fails before any test runs: a fixture reads a file that only exists on the author's machine. I am rewriting the fixture to build its data in memory, then re-running." },
      ],
      { type: "running" },
      14,
    ),
  ],
  "Release notes": [
    userMessage("notes-user", "Draft the release notes from this week's changes. Do not publish anything until the audience is confirmed.", 12),
    assistantMessage(
      "notes-assistant",
      [
        { type: "text", text: "Draft is ready. Before publishing I need two things from you: permission to run the publish command, and which audience the notes target. The draft itself is in the conversation above." },
      ],
      { type: "requires-action", reason: "tool-calls" },
      15,
    ),
  ],
  "API audit": [
    userMessage("api-user", "Audit the public endpoints against the published contract and list every mismatch.", 12),
    assistantMessage(
      "api-assistant",
      [
        toolCall("api-fetch", "fetch_endpoint", { path: "/status" }, { result: "502 Bad Gateway", isError: true }),
        { type: "text", text: "Stopped: /status returned 502 three times in a row, so the audit cannot trust its answers. I recorded the mismatch and the failing calls, but did not mark the rest as checked." },
      ],
      { type: "incomplete", reason: "error" },
      13,
    ),
  ],
};

const DISPATCH_ARGS: Record<string, { task: string; result?: unknown }> = {
  "Docs sweep": { task: "Sweep the docs for stale commands and example output.", result: "Done — 3 stale commands fixed; one flagged for review." },
  "Test repair": { task: "Fix the checkout suite failing on a clean install.", },
  "Release notes": { task: "Draft the release notes; publish only after confirmation.", },
  "API audit": { task: "Audit the public endpoints against the published contract.", },
};

/** The coordinator's own chat: the prompt, then one dispatch per worker, each carrying its nested transcript. */
const INITIAL_MESSAGES: ThreadMessageLike[] = [
  { id: "user-1", role: "user", content: [{ type: "text", text: "Split this week's cleanup into parallel workers, and keep me posted. I will answer anything that needs a person." }] },
  {
    id: "coordinator-1",
    role: "assistant",
    status: { type: "running" },
    content: [
      { type: "text", text: "Splitting it into four workers and running them in parallel. I will collect the results here — anything that needs a person comes to you, not to a worker's conversation." },
      ...WORKERS.map((worker, i) => ({
        type: "tool-call" as const,
        toolCallId: `dispatch-${i + 1}`,
        toolName: "dispatch_subagent",
        args: { name: worker.name, model: worker.model, task: DISPATCH_ARGS[worker.name]?.task ?? "" },
        messages: TRANSCRIPTS[worker.name] ?? [],
        ...(DISPATCH_ARGS[worker.name]?.result !== undefined ? { result: DISPATCH_ARGS[worker.name].result } : {}),
      })),
    ],
  },
];

/**
 * How a worker reads. Not from the tool call's `status` prop: with no result yet the runtime reports "running" even for the
 * waiting and failed workers, whose nested transcripts are what settle them — so the label comes from this prototype's own data.
 */
const WORKER_STATES: Record<string, string> = {
  "Docs sweep": "Done",
  "Test repair": "Working",
  "Release notes": "Waiting on you",
  "API audit": "Failed",
};

/** One worker's nested conversation, inside its dispatch card. Read-only by construction: MessagePartPrimitive.Messages renders it in a readonly thread context. */
function WorkerTranscript() {
  return (
    <MessagePartPrimitive.Messages>
      {({ message }) => (
        <MessagePrimitive.Root>
          <div className={cn("grid gap-3 border-t border-border pt-3", message.role === "user" ? "" : "")}>
            <MessagePrimitive.Parts
              components={{
                Text: ({ text }: TextMessagePartProps) => (
                  <p className={cn("text-[15px] leading-relaxed whitespace-pre-wrap wrap-anywhere", message.role === "user" && "grid max-w-[85%] min-w-0 justify-self-end rounded-[20px] bg-bubble px-4 py-2.5 text-bubble-foreground")}>
                    {text}
                  </p>
                ),
                Reasoning: ({ text }: ReasoningMessagePartProps) => (
                  <details className="text-sm text-muted-foreground">
                    <summary className="cursor-pointer">Thinking</summary>
                    <p className="mt-1 border-l-2 border-border pl-3 italic">{text}</p>
                  </details>
                ),
                tools: {
                  Fallback: ({ toolName, result, isError }: ToolCallMessagePartProps) => (
                    <p className={cn("rounded-md border px-3 py-2 font-mono text-label", isError ? "border-destructive/50 text-destructive" : "border-border bg-muted")}>
                      {toolName}
                      {result !== undefined ? ` → ${String(result)}` : ""}
                    </p>
                  ),
                },
              }}
            />
          </div>
        </MessagePrimitive.Root>
      )}
    </MessagePartPrimitive.Messages>
  );
}

/** The dispatch tool's card: the worker, what it was sent to do, and its own conversation nested underneath. */
const toolkit = defineToolkit({
  dispatch_subagent: {
    type: "backend",
    render: ({ args }: ToolCallMessagePartProps) => {
      const name = String(args?.name ?? "Worker");
      const task = String(args?.task ?? "");
      return (
        <section aria-label={name} className="grid gap-3 rounded-lg border border-border bg-card p-4">
          <header className="flex flex-wrap items-baseline gap-2">
            <h3 className="text-[15px] font-medium">{name}</h3>
            <span className="text-label text-muted-foreground">{WORKER_STATES[name] ?? "Working"}</span>
            {WORKER_STATES[name] === "Failed" && <span className="text-label text-destructive">See its conversation below.</span>}
          </header>
          {task && <p className="text-sm text-muted-foreground">{task}</p>}
          <WorkerTranscript />
        </section>
      );
    },
  },
});

/** The coordinator's turns: the person's prompt as a bubble, the coordinator's answer with the worker cards in it. */
function UserMessage() {
  return (
    <MessagePrimitive.Root>
      <MessagePrimitive.Parts
        components={{
          Text: ({ text }: TextMessagePartProps) => (
            <div className="grid max-w-[85%] min-w-0 justify-self-end rounded-[20px] bg-bubble px-4 py-2.5 text-bubble-foreground">
              <p className="text-[15px] leading-relaxed whitespace-pre-wrap wrap-anywhere">{text}</p>
            </div>
          ),
        }}
      />
    </MessagePrimitive.Root>
  );
}

function AssistantMessage() {
  return (
    <MessagePrimitive.Root>
      <div className="grid gap-4">
        <MessagePrimitive.Parts
          components={{
            Text: ({ text }: TextMessagePartProps) => <p className="text-[15px] leading-relaxed whitespace-pre-wrap wrap-anywhere">{text}</p>,
            Reasoning: ({ text }: ReasoningMessagePartProps) => (
              <details className="text-sm text-muted-foreground">
                <summary className="cursor-pointer">Thinking</summary>
                <p className="mt-1 border-l-2 border-border pl-3 italic">{text}</p>
              </details>
            ),
            tools: {
              Fallback: ({ toolName }: ToolCallMessagePartProps) => <p className="rounded-md border border-border bg-muted px-3 py-2 font-mono text-label">{toolName}</p>,
            },
          }}
        />
      </div>
    </MessagePrimitive.Root>
  );
}

/** What waits on the person, answered here only: the buttons change local state, nothing is sent anywhere. */
function NeedsYou() {
  const [answered, setAnswered] = useState<Record<string, string>>({});
  const answer = (id: string, value: string) => setAnswered(prev => ({ ...prev, [id]: value }));
  const question = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    answer("audience", String(data.get("audience") ?? ""));
  };
  return (
    <div className="grid gap-2">
      {Object.entries(answered).map(([id, value]) => (
        <p key={id} className="px-3 text-[12px] text-muted-foreground" data-testid="prototype-answered">
          Answered in this prototype — nothing was sent. ({id}: {value})
        </p>
      ))}
      <section aria-labelledby="needs-h" className="grid gap-3 rounded-lg border border-warning bg-card px-5 py-4">
        <h2 id="needs-h" className="text-data font-semibold">
          Needs you
        </h2>
        <p className="text-xs text-muted-foreground">From the Release notes worker. Its own conversation above is read-only, so the answer lands here.</p>
        {"permission" in answered ? null : (
          <div className="grid gap-2" data-testid="prototype-request" data-kind="permission">
            <p className="text-sm font-medium break-words">Run the publish command for the release notes?</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => answer("permission", "Allow once")}>
                Allow once
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => answer("permission", "Deny")}>
                Deny
              </Button>
            </div>
          </div>
        )}
        {"audience" in answered ? null : (
          <form className="grid gap-2" data-testid="prototype-request" data-kind="question" onSubmit={question}>
            <p className="text-sm font-medium break-words">Which audience should the release notes target?</p>
            <NativeSelect name="audience" required defaultValue="Developers">
              <NativeSelectOption value="Developers">Developers</NativeSelectOption>
              <NativeSelectOption value="Everyone">Everyone</NativeSelectOption>
              <NativeSelectOption value="Internal only">Internal only</NativeSelectOption>
            </NativeSelect>
            <div className="flex gap-2">
              <Button type="submit" size="sm">
                Answer
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => answer("audience", "Declined")}>
                Decline
              </Button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

/** Beside the conversation on a wide screen, over it on a narrow one: the coordinator's plan and the ready-made worker list. */
function Panels() {
  return (
    <aside className="grid min-w-0 content-start gap-4 max-lg:order-first" data-testid="prototype-panels">
      <section aria-labelledby="plan-h" className="grid gap-2 rounded-lg border border-border bg-card px-4 py-3">
        <h2 id="plan-h" className="sr-only">
          Plan
        </h2>
        <AgentPlan
          title="Coordinator's plan"
          activeIndex={1}
          steps={[
            "Split the work into workers",
            { label: "Run the workers in parallel", description: "Docs sweep is done; the rest are in flight." },
            "Answer the release-notes prompt",
            "Summarise the findings",
          ]}
        />
      </section>
      <section aria-labelledby="workers-h" className="grid gap-2 rounded-lg border border-border bg-card px-4 py-3">
        <h2 id="workers-h" className="text-data font-semibold">
          Workers
        </h2>
        <SubagentList agents={WORKERS} completedCount={1} progress={[100, 65, 30, 45]} showSummary={false} summaryAgent={{ name: "Summarise findings", model: "demo-fast" }} />
        <p className="text-label text-muted-foreground">
          The list shows progress only; Release notes is waiting on you and API audit failed — each worker's own card in the chat says which.
        </p>
      </section>
    </aside>
  );
}

export function PrototypeWorkers() {
  const [messages, setMessages] = useState<ThreadMessageLike[]>(INITIAL_MESSAGES);
  const runtime = useExternalStoreRuntime<ThreadMessageLike>({
    messages,
    convertMessage: m => m,
    onNew: async (m: AppendMessage) => {
      const text = m.content.map(p => (p.type === "text" ? p.text : "")).join("").trim();
      if (text) {
        setMessages(prev => [...prev, { id: `user-${prev.length + 1}`, role: "user", content: [{ type: "text", text }] }]);
      }
    },
  });
  const config = AuiConfig({ tools: Tools({ toolkit }) });
  return (
    <AssistantRuntimeProvider runtime={runtime} config={config}>
      <main className="flex h-dvh flex-col overflow-hidden bg-background">
        <header className="shrink-0 border-b border-border px-5 py-3 max-nav:px-3">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Prototype — not a real session</p>
          <h1 className="text-lg font-semibold">Coordinator's workers</h1>
          <p className="text-sm text-muted-foreground">Made-up data, no hub. The chat, plan and worker list are assistant-ui's; the answers below change nothing but this page.</p>
        </header>
        <ThreadPrimitive.Viewport className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className="mx-auto flex w-full max-w-[1100px] shrink-0 grow flex-col gap-4 px-5 pt-4 max-nav:px-3">
            <div className="flex grow flex-col gap-4 lg:grid lg:grid-flow-col lg:grid-cols-[minmax(0,1fr)] lg:auto-cols-[300px]">
              <section aria-labelledby="chat-h" className="flex min-w-0 grow flex-col gap-4">
                <h2 id="chat-h" className="sr-only">
                  Coordinator's conversation
                </h2>
                <ol className="grid grid-cols-1 gap-5 pb-6">
                  <ThreadPrimitive.Messages components={{ UserMessage: () => <UserMessage />, AssistantMessage: () => <AssistantMessage /> }} />
                </ol>
              </section>
              <Panels />
            </div>
            <ThreadPrimitive.ViewportFooter className="sticky bottom-0 z-10 bg-background/95 pt-2 pb-3 backdrop-blur">
              <div className="mx-auto grid w-full max-w-[820px] gap-2">
                <NeedsYou />
                <ComposerPrimitive.Root className="flex items-end gap-2 rounded-2xl border border-border bg-card px-3 py-2">
                  <ComposerPrimitive.Input className="flex-1 bg-transparent text-[15px] leading-[22px] outline-none placeholder:text-muted-foreground" placeholder="Message the coordinator…" />
                  <Button type="submit" size="sm">
                    Send
                  </Button>
                </ComposerPrimitive.Root>
              </div>
            </ThreadPrimitive.ViewportFooter>
          </div>
        </ThreadPrimitive.Viewport>
      </main>
    </AssistantRuntimeProvider>
  );
}
