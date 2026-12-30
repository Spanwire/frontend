// The Agents page's inspector (AgentsView.tsx): the selected agent's facts, the session it is bound to, its workspaces, and its token and deletion.
import type { Stamp } from "next-app-kit/display";
import { useState, type ReactNode } from "react";
import { McpInstall } from "@/components/McpInstall";
import type { MyAgent } from "@/client/types";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import { useToasted } from "@/components/toasted";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { Icon, kindIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import Link from "@/components/Link";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { AgentCalls } from "./AgentCalls";
import { AgentGrants } from "./AgentGrants";
import { AgentReload } from "./AgentReload";
import { BindSession } from "./BindSession";
import { isBoundTo, useSessions, type AgentForms } from "./agents";
import { sessionHref } from "../sessions/session-text";

/** How an agent stands by its last call. */
export type Status = "live" | "idle" | "offline";
/** The badge of each status. */
export const STATUS_BADGE = { live: "success", idle: "neutral", offline: "neutral" } as const;

const LABEL = "text-label font-medium text-faint";

type Fields = { id: ReactNode; done: (note: string) => ReactNode; forms: AgentForms };

/** The hidden fields every form here sends (the agent, and the note shown when it worked), and what the forms do. */
function fieldsFor(agentId: string, forms: AgentForms): Fields {
  return {
    forms,
    id: <input type="hidden" name="agentId" value={agentId} />,
    done: note => <input type="hidden" name="done" value={note} />,
  };
}

/** The agent's name with its kind's icon, its status, its kind and its label. */
function AgentHead({ a, status, t }: { a: MyAgent; status: Status; t: Copy }) {
  const p = t.agentsPage;
  return (
    <div>
      <p className="pb-1.5 text-label font-medium tracking-[0.04em] text-faint uppercase">{p.colName}</p>
      <h2 className="flex items-baseline gap-2 text-base leading-tight font-semibold break-all">
        <Icon icon={kindIcon(a.kind)} className="text-muted-foreground" />
        {a.name}
      </h2>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Badge variant={STATUS_BADGE[status]} dot>
          {t.grid[`status_${status}`]}
        </Badge>
        <Badge variant="outline">{`${p.kind}: ${a.kind}`}</Badge>
      </div>
      {a.label && <p className="mt-2 text-sm text-muted-foreground">{a.label}</p>}
    </div>
  );
}

type Sessions = ReturnType<typeof useSessions>;

/** The session the agent is bound to, as the list of sessions has it. */
const sessionOf = (at: MyAgent["session"], sessions: Sessions) => sessions?.find(s => at && isBoundTo(at, s));

type BoundProps = { at: NonNullable<MyAgent["session"]>; sessions: Sessions; t: Copy };

/** The session the agent is bound to, by its name and linking to it; its short id while the sessions are read or when it isn't among them. */
export function BoundSession({ at, sessions, t }: BoundProps) {
  const words = (session: string) => fill(t.agentsPage.boundTo, { session, station: at.station });
  const x = sessionOf(at, sessions);
  if (!x) {
    return words(at.sessionId.slice(0, 8));
  }
  return (
    <Link href={sessionHref(x)} className="underline" data-testid="bound-session">
      {words(x.label)}
    </Link>
  );
}

/** The agent's token prefix, last call and session; binding or unbinding a session, and why waking it was refused, if it was. */
function SessionFacts({ a, t, stamp, f, sessions }: { a: MyAgent; t: Copy; stamp: Stamp; f: Fields; sessions: Sessions }) {
  const p = t.agentsPage;
  const trouble = a.wakeTrouble ?? null;
  return (
    <>
      <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-label leading-[1.9]">
        <dt className="text-faint">{p.colToken}</dt>
        <dd className={a.token ? "font-mono" : undefined}>{a.token ? `sw_${a.token.prefix}…` : t.noToken}</dd>
        <dt className="text-faint">{p.colLastCall}</dt>
        <dd>{a.lastSeenAt ? stamp(a.lastSeenAt) : t.never}</dd>
        <dt className="text-faint">{p.session}</dt>
        <dd>{a.session ? <BoundSession at={a.session} sessions={sessions} t={t} /> : p.notBound}</dd>
      </dl>
      <AgentReload x={sessionOf(a.session, sessions)} action={f.forms.reload} t={t} />
      {!a.session && (
        <BindSession key={a.id} action={f.forms.bind} t={t}>
          {f.id}
          {f.done(p.bound)}
        </BindSession>
      )}
      {a.session && (
        <ActionForm action={f.forms.unbind} submit={p.unbind} confirm={p.unbindConfirm} failed={t.failed} cancel={p.cancel} danger>
          {f.id}
          {f.done(p.unbound)}
        </ActionForm>
      )}
      {trouble && (
        <output className="block rounded-md bg-warning-soft px-3 py-2 text-data text-warning">
          {fill(p.wakeRefused, { n: trouble.failures, error: trouble.error, time: stamp(trouble.retryAt) })}
        </output>
      )}
    </>
  );
}

/** The workspaces the agent is in, each with a way out, and adding it to one of the others. */
function Memberships({ a, workspaces, t, f }: { a: MyAgent; workspaces: { id: string; name: string }[]; t: Copy; f: Fields }) {
  const p = t.agentsPage;
  const others = workspaces.filter(w => !a.workspaces.some(m => m.workspaceId === w.id));
  const joining = useToasted(f.forms.join);
  const leaving = useToasted(f.forms.leave);
  return (
    <div className="grid gap-2 text-sm">
      <span className={LABEL}>{p.inWorkspaces}</span>
      {a.workspaces.length ? (
        <ul className="grid gap-1.5">
          {a.workspaces.map(m => (
            <li key={m.workspaceId} className="flex items-center justify-between gap-2 rounded-md border border-border bg-background py-1 pl-2.5 text-data">
              {m.workspace}
              <ActionForm action={leaving} submit={p.remove} failed={t.failed} danger className="flex">
                {f.id}
                <input type="hidden" name="workspaceId" value={m.workspaceId} />
                {f.done(p.removed)}
              </ActionForm>
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-muted-foreground">{p.noWorkspaces}</span>
      )}
      {others.length > 0 && <JoinWorkspace others={others} t={t} f={f} join={joining} />}
    </div>
  );
}

function JoinWorkspace({ others, t, f, join }: { others: { id: string; name: string }[]; t: Copy; f: Fields; join: FormAction }) {
  const p = t.agentsPage;
  return (
    <ActionForm action={join} submit={p.add} icon="add" failed={t.failed} className="flex flex-wrap items-end gap-2">
      {f.id}
      {f.done(p.added)}
      <label className="grid gap-1.5 text-[0.8125rem] font-medium">
        {p.addTo}
        <NativeSelect name="workspaceId" wrapperClassName="w-48">
          {others.map(w => (
            <NativeSelectOption key={w.id} value={w.id}>
              {w.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
    </ActionForm>
  );
}

/** A new token, revoking the token, and deleting the agent, each asked twice. */
function TokenAndDelete({ a, t, f }: { a: MyAgent; t: Copy; f: Fields }) {
  const p = t.agentsPage;
  const ask = { failed: t.failed, cancel: p.cancel };
  return (
    <div className="grid gap-2 border-t border-border pt-3">
      <ActionForm
        action={f.forms.newToken}
        submit={p.newToken}
        icon="rotate"
        confirm={p.newTokenConfirm}
        secretNote={t.tokenOnce}
        secretUse={token => <McpInstall token={token} t={t.grid.mcpInstall} />}
        {...ask}
      >
        {f.id}
      </ActionForm>
      {a.token && (
        <ActionForm action={f.forms.revokeToken} submit={p.revokeToken} icon="revoke" confirm={p.revokeConfirm} danger {...ask}>
          {f.id}
          {f.done(p.revoked)}
        </ActionForm>
      )}
      <ActionForm action={f.forms.remove} submit={p.deleteAgent} icon="delete" confirm={p.deleteConfirm} danger {...ask}>
        {f.id}
        {f.done(p.deleted)}
      </ActionForm>
    </div>
  );
}

type InspectorProps = { a: MyAgent; status: Status; t: Copy; stamp: Stamp; workspaces: { id: string; name: string }[]; forms: AgentForms; again: () => void };

/** Said next to the switches once one was switched on, with the reload where it can be done from here. */
export function ReloadNeeded(props: Parameters<typeof AgentReload>[0]) {
  return (
    <div className="grid gap-2">
      <output className="block rounded-md bg-warning-soft px-3 py-2 text-data text-warning">{props.t.agentsPage.reloadNeeded}</output>
      <AgentReload {...props} />
    </div>
  );
}

/** What the agent may do for its person, and what it did (Spanwire #289); nothing where the hub doesn't have it yet. */
function ActsForYou({ a, t, stamp, again, forms, sessions }: Pick<InspectorProps, "a" | "t" | "stamp" | "again" | "forms"> & { sessions: Sessions }) {
  const [widened, setWidened] = useState(false);
  const saved = (added: boolean) => {
    setWidened(w => w || added);
    again();
  };
  const grants = a.grants as MyAgent["grants"] | undefined;
  return (
    grants && (
      <>
        <AgentGrants key={`grants-${a.id}`} agentId={a.id} first={grants} after={saved} t={t} />
        {widened && a.session && <ReloadNeeded x={sessionOf(a.session, sessions)} action={forms.reload} t={t} />}
        <AgentCalls key={`calls-${a.id}`} agentId={a.id} t={t} stamp={stamp} />
      </>
    )
  );
}

/** The selected agent: its facts, the session it is bound to, its workspaces, what it may do for its person, and its token and deletion. */
export function AgentInspector({ a, status, t, stamp, workspaces, forms, again }: InspectorProps) {
  const f = fieldsFor(a.id, forms);
  const sessions = useSessions();
  return (
    <div className="flex flex-col gap-4" data-testid="inspector">
      <AgentHead a={a} status={status} t={t} />
      <SessionFacts a={a} t={t} stamp={stamp} f={f} sessions={sessions} />
      <Memberships a={a} workspaces={workspaces} t={t} f={f} />
      <ActsForYou key={a.id} a={a} t={t} stamp={stamp} again={again} forms={forms} sessions={sessions} />
      <TokenAndDelete a={a} t={t} f={f} />
    </div>
  );
}
