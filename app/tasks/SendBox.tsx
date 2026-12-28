// The send box (#124, part of WEB #119): one box that sends something into a workspace. Its text, and "To": any free agent makes it a
// task, a chosen agent a message there. The task's station and coding agent stay folded away under Options, shown only while it will be a
// task. Ctrl+Enter or ⌘+Enter sends; a refusal keeps the text and shows the hub's reason. All sending lives in send.ts.
import { useId, type KeyboardEvent } from "react";
import { StationOptions } from "@/app/sessions/StationOptions";
import type { StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { Icon, ACTION_ICONS } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { keyOf } from "../messages/party";
import type { TasksCopy } from "./board";
import { MAX_TEXT, sendName, sendNote, useSend, type SendBoxInput } from "./send";

type Props = SendBoxInput & {
  stations: StationView[];
  agents: { id: string; name: string }[];
  disabled: boolean;
};

type ChoiceProps = {
  id: string;
  label: string;
  any: string;
  value: string;
  set: (v: string) => void;
  options: { id: string; name: string; machine?: string | null }[];
};

/** One of the folded choices: "any" first. */
function Choice({ id, label, any, value, set, options }: ChoiceProps) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} value={value} onChange={e => set(e.target.value)}>
        <NativeSelectOption value="">{any}</NativeSelectOption>
        <StationOptions options={options.map(o => ({ value: o.id, label: o.name, machine: o.machine ?? null }))} />
      </NativeSelect>
    </div>
  );
}

/** The folded choices, only while the box will send a task: which station and which agent, each "any" until chosen. */
function Options({
  id,
  f,
  t,
  stations,
  agents,
}: {
  id: string;
  f: ReturnType<typeof useSend>;
  t: TasksCopy;
  stations: StationView[];
  agents: { id: string; name: string }[];
}) {
  return (
    <details className="group min-w-0 flex-1">
      <summary className="flex w-fit cursor-pointer list-none items-baseline gap-1 rounded-md text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <Icon icon={ACTION_ICONS.expand} className="group-open:rotate-90" />
        {t.options}
      </summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Choice id={`${id}-station`} label={t.station} any={t.anyStation} value={f.station} set={f.setStation} options={stations} />
        <Choice id={`${id}-agent`} label={t.agent} any={t.anyAgent} value={f.agent} set={f.setAgent} options={agents} />
      </div>
    </details>
  );
}

/** "To": any free agent (a task), or one of the workspace's agents by name (a message to it). */
function ToChoice({ id, f, t }: { id: string; f: ReturnType<typeof useSend>; t: TasksCopy }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`${id}-to`}>{t.sendTo}</Label>
      <NativeSelect id={`${id}-to`} value={f.to} onChange={e => f.setTo(e.target.value)}>
        <NativeSelectOption value="">{t.sendAny}</NativeSelectOption>
        {f.directory.map(d => (
          <NativeSelectOption key={keyOf(d)} value={keyOf(d)}>
            {d.agent}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

/** Which workspace the box sends into, asked first and required on the board of every workspace (WEB #123). */
function WorkspaceChoice({ id, f, t, workspaces }: { id: string; f: ReturnType<typeof useSend>; t: TasksCopy; workspaces: { id: string; name: string }[] }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`${id}-workspace`}>{t.workspace}</Label>
      <NativeSelect id={`${id}-workspace`} required value={f.chosen} onChange={e => f.setChosen(e.target.value)}>
        <NativeSelectOption value="">{t.chooseWorkspace}</NativeSelectOption>
        {workspaces.map(w => (
          <NativeSelectOption key={w.id} value={w.id}>
            {w.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

/** The text with the line that says what it will be — announced as it changes — and, after a refusal, the hub's reason; Ctrl+Enter or
 * ⌘+Enter sends. */
function TextField({ id, f, t }: { id: string; f: ReturnType<typeof useSend>; t: TasksCopy }) {
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      f.submit();
    }
  };
  return (
    <>
      <Textarea
        id={`${id}-text`}
        name="text"
        rows={3}
        required
        maxLength={MAX_TEXT}
        value={f.text}
        placeholder={t.sendPlaceholder}
        aria-describedby={`${id}-hint${f.error ? ` ${id}-error` : ""}`}
        aria-invalid={f.error ? true : undefined}
        onChange={e => f.setText(e.target.value)}
        onKeyDown={keys}
      />
      <p id={`${id}-hint`} aria-live="polite" className="text-xs text-muted-foreground">
        {sendNote(f.kind, t, f.directory, f.to)}
      </p>
      {f.error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {f.error}
        </p>
      )}
    </>
  );
}

/** The send box; on the board of every workspace it asks for the workspace first (WEB #123), and sends nothing without it. */
export function SendBox({ t, post, stations, agents, workspace, workspaces, disabled }: Props) {
  const id = useId();
  const f = useSend({ t, post, workspace, workspaces });
  const name = sendName(workspace, workspaces, f.chosen);
  const label = name ? fill(t.sendLabel, { name }) : t.sendLabelNone;
  return (
    <form onSubmit={f.submit} className="grid gap-3 rounded-2xl border border-border bg-card p-4" aria-labelledby={`${id}-label`}>
      <Label id={`${id}-label`} htmlFor={`${id}-text`} className="text-[0.9375rem] font-semibold">
        {label}
      </Label>
      <TextField id={id} f={f} t={t} />
      {f.asked && workspaces ? <WorkspaceChoice id={id} f={f} t={t} workspaces={workspaces} /> : null}
      <ToChoice id={id} f={f} t={t} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        {f.kind === "task" ? <Options id={id} f={f} t={t} stations={stations} agents={agents} /> : <span />}
        <Button type="submit" disabled={disabled || !f.ready}>
          {f.pending ? t.sending : t.send}
        </Button>
      </div>
    </form>
  );
}
