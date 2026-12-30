// Binding an agent to one of the person's running sessions from the Agents page (#82).
import { type ReactNode } from "react";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import type { Copy } from "@/components/copy";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useSessions } from "./agents";

/** A session as the picker needs it. */
export type Bindable = {
  sessionId: string;
  stationId: string;
  station: string;
  label: string;
  agent: string | null;
  stopped: boolean;
  startedAt: string | null;
};

/** The running sessions no agent works as, the newest first. */
export function free(sessions: Bindable[]): Bindable[] {
  return sessions.filter(s => !s.stopped && !s.agent).sort((a, b) => (b.startedAt ?? "").localeCompare(a.startedAt ?? ""));
}

/** The picker over `sessions` and its button; a line instead when there is none. `children` are the form's hidden fields. */
export function BindForm({ sessions, action, t, children }: { sessions: Bindable[]; action: FormAction; t: Copy; children?: ReactNode }) {
  const p = t.agentsPage;
  if (!sessions.length) {
    return <p className="text-sm text-muted-foreground">{p.noFreeSession}</p>;
  }
  return (
    <ActionForm action={action} submit={p.bind} icon="add" failed={t.failed} className="flex flex-wrap items-end gap-2">
      {children}
      <label className="grid gap-1.5 text-[0.8125rem] font-medium">
        {p.bindTo}
        <NativeSelect name="session" wrapperClassName="w-48">
          {sessions.map(s => (
            <NativeSelectOption key={`${s.stationId} ${s.sessionId}`} value={`${s.stationId} ${s.sessionId}`}>
              {`${s.label} · ${s.station}`}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
    </ActionForm>
  );
}

/** Offers the person's free running sessions; nothing until they are read. */
export function BindSession({ action, t, children }: { action: FormAction; t: Copy; children: ReactNode }) {
  const read = useSessions();
  const sessions = read && free(read);
  return (
    sessions && (
      <BindForm sessions={sessions} action={action} t={t}>
        {children}
      </BindForm>
    )
  );
}
