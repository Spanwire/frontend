// The tool calls of a driven session's conversation (#222), folded as the Claude app folds them (#284): a run of steps is one line that
// says what ran ("2 commands run", or the step running now) and opens to each step, which opens to its files, diffs and output. The group
// and each step are assistant-ui's ready-made ones (web#154); what they say, and the files and diffs, are this app's. Each step comes as a
// tool-call part with its row as the artifact.
import { useAuiState, type ToolCallMessagePartProps } from "@assistant-ui/react";
import { useState, type PropsWithChildren } from "react";
import type { ThreadGroupPart } from "@/components/assistant-ui/elements/thread.aui";
import { ToolFallbackContent, ToolFallbackResult, ToolFallbackRoot, ToolFallbackTrigger } from "@/components/assistant-ui/elements/tool-fallback.aui";
import { ToolGroupContent, ToolGroupRoot, ToolGroupTrigger } from "@/components/assistant-ui/elements/tool-group.aui";
import { fill } from "@/components/fill";
import { cn } from "@/lib/utils";
import type { SessionCopy } from "./copy";
import { sendsMessage, toolTitle, type Diff, type Item } from "./timeline";

type Tool = Extract<Item, { kind: "tool" }>;

/** A message on Spanwire: the green edge of the wire, so it reads apart from the session's own turns. */
export const WIRE = "rounded-md border-l-2 border-success bg-muted/50 py-1.5 pr-2 pl-3";

const isRunning = (x: Tool) => x.status === "in_progress" || x.status === "pending";

/** A step's status as assistant-ui's, which picks its icon. */
function statusOf(x: Tool) {
  if (isRunning(x)) {
    return "running";
  }
  return x.status === "failed" ? "incomplete" : "complete";
}

/** The changes a tool call made, each file folded away. */
function Diffs({ diffs, t }: { diffs: Diff[]; t: SessionCopy }) {
  return diffs.map(d => (
    <details key={d.path} className="text-data">
      <summary className="cursor-pointer">{fill(t.diff, { path: d.path })}</summary>
      <pre className="mt-1 max-h-80 overflow-auto rounded-md bg-muted p-2 font-mono text-label whitespace-pre-wrap">
        {d.oldText !== null && d.oldText.split("\n").map((l, i) => <span key={`o${i}`} className="block text-destructive">{`- ${l}`}</span>)}
        {d.newText.split("\n").map((l, i) => (
          <span key={`n${i}`} className="block">{`+ ${l}`}</span>
        ))}
      </pre>
    </details>
  ));
}

/** A tool call: what it is and its status, and opened, the files it touched, its diffs and its output. */
function ToolStep({ x, t }: { x: Tool; t: SessionCopy }) {
  const status = (t as Record<string, string>)[`toolStatus_${x.status}`] ?? x.status;
  const wire = sendsMessage(x.title);
  const label = [stepName(x, t), x.status !== "completed" && status, wire && t.keptOnSpanwire].filter(Boolean).join(" · ");
  return (
    <ToolFallbackRoot data-testid="tool-call" data-status={x.status} className={cn(wire && WIRE)}>
      <ToolFallbackTrigger label={label} status={statusOf(x)} />
      <ToolFallbackContent>
        {x.files.length > 0 && <p className="font-mono text-label text-muted-foreground break-all">{x.files.join(" · ")}</p>}
        <Diffs diffs={x.diffs} t={t} />
        {x.output && <ToolFallbackResult result={x.output} />}
        {x.output && x.truncated && <p className="text-label text-muted-foreground">{t.truncated}</p>}
      </ToolFallbackContent>
    </ToolFallbackRoot>
  );
}

/** What a run of steps says folded: the one running now, else how many of each kind ("3 commands, 1 tool"), and how many failed. */
function stepsText(steps: Tool[], t: SessionCopy): string {
  const running = steps.findLast(isRunning);
  if (running) {
    return stepName(running, t);
  }
  const failed = steps.filter(x => x.status === "failed").length;
  const parts = countsOf(steps, t as Record<string, string>);
  const ran = parts.join(", ");
  return failed ? `${ran} · ${fill(t.stepsFailed, { n: String(failed) })}` : ran;
}

/**
 * How many steps ran: a run of one kind says it ("3 commands run", or "2 steps" for a kind without words); a mixed run names each kind
 * plainly, in the order they first ran ("3 commands, 1 tool").
 */
function countsOf(steps: Tool[], words: Record<string, string>): string[] {
  const counts = new Map<string, number>();
  for (const x of steps) {
    const kind = words[`many_${x.toolKind}`] ? `_${x.toolKind}` : "";
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const say = (one: string, many: string, n: number) => (n === 1 ? words[one]! : fill(words[many]!, { n: String(n) }));
  if (counts.size === 1) {
    const [kind] = [...counts.keys()];
    return [say(`step${kind}`, `steps${kind}`, steps.length)];
  }
  return [...counts].map(([kind, n]) => say(`one${kind}`, `many${kind}`, n));
}

/** What a step is called: its title, else the tool's own name, else its kind; "Tool" only when the agent said none of them. */
export function stepName(x: Tool, t: SessionCopy): string {
  const kind = (t as Record<string, string>)[`kind_${x.toolKind}`];
  return toolTitle(x.title) || toolTitle(x.name) || kind || t.tool;
}

/** A run of tool calls as one line that opens to the list of its steps. */
function ToolSteps({ group, children, t }: PropsWithChildren<{ group: ThreadGroupPart; t: SessionCopy }>) {
  const [open, setOpen] = useState(false);
  const parts = useAuiState(s => s.message.parts);
  const steps = group.indices.flatMap(i => {
    const p = parts[i];
    return p?.type === "tool-call" ? [p.artifact as Tool] : [];
  });
  const running = steps.some(isRunning);
  return (
    <ToolGroupRoot variant="ghost" open={open} onOpenChange={setOpen} data-testid="tool-steps" data-running={running}>
      <ToolGroupTrigger count={steps.length} active={running} label={stepsText(steps, t)} />
      <ToolGroupContent>{children}</ToolGroupContent>
    </ToolGroupRoot>
  );
}

/** The thread's parts for tool calls, in this session's words. */
export const toolParts = (t: SessionCopy) => ({
  ToolFallback: ({ artifact }: ToolCallMessagePartProps) => <ToolStep x={artifact as Tool} t={t} />,
  ToolGroup: ({ group, children }: PropsWithChildren<{ group: ThreadGroupPart }>) => (
    <ToolSteps group={group} t={t}>
      {children}
    </ToolSteps>
  ),
});
