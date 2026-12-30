// The Agents page's hook (ADR 0045, ADR 0059, #287, #316): the person's agents in the sort the address or their last pick names, the
// workspaces to put one in, what the address asks to see, and what the page's forms do, each reading the page again.
import { useSearchParams } from "@/client/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AGENT_SHOWS, AGENT_SORTS, shows, type AgentShow, type AgentSort } from "@/client/agent-order";
import { call } from "@/client/hub";
import type { ListSessionsOk } from "@/client/hub-types";
import type { MyAgent, Workspace } from "@/client/types";
import type { FormAction } from "@/components/ActionForm";
import type { Copy } from "@/components/copy";
import { hubRefusalText } from "@/components/failure";
import { field, hubAction } from "@/components/hub-action";

/** What making an agent answered: its name and its token, shown once, or the error. */
export type AgentMade = { ok: true; name: string; token: string } | { ok: false; error: string } | null;

/** What the list's address carries (#287): the search, the sort and which agents to show. */
export type View = { q: string; sort?: AgentSort; show: AgentShow };

/** What the agent's forms do. */
export type AgentForms = {
  newToken: FormAction;
  revokeToken: FormAction;
  remove: FormAction;
  join: FormAction;
  leave: FormAction;
  bind: FormAction;
  unbind: FormAction;
  reload: FormAction;
};

/** The Agents page's address with the view and the selected agent. */
export function agentsHref(view: View, agentId?: string): string {
  const { q, sort, show } = view;
  return `/agents?${new URLSearchParams({ ...(q ? { q } : {}), ...(sort ? { sort } : {}), ...(show !== "all" ? { show } : {}), ...(agentId ? { id: agentId } : {}) })}`;
}

/** An agent's page. */
export const agentHref = (agentId: string) => agentsHref({ q: "", show: "all" }, agentId);

/** The key of a session in `boundAgents`. */
export const boundKey = (stationId: string, sessionId: string) => `${stationId} ${sessionId}`;

/** The person's agents that are bound to a session, by that session: a session names its agent, the agent's page needs its id. */
export const boundAgents = (agents: MyAgent[]) =>
  new Map(agents.flatMap(a => (a.session ? [[boundKey(a.session.stationId, a.session.sessionId), a.id] as const] : [])));

type Bindable = { stationId: string; sessionId: string; shortId?: string | null };

/** The ids a binding may name the session by: the hub stores the full one or the short one (#157). */
const idsOf = (x: Bindable) => (x.shortId ? [x.sessionId, x.shortId] : [x.sessionId]);

/** The id in `bound` of the agent bound to the session. */
export const agentOfSession = (bound: Map<string, string>, x: Bindable) =>
  idsOf(x)
    .map(id => bound.get(boundKey(x.stationId, id)))
    .find(Boolean);

/** Whether a binding names this session. */
export const isBoundTo = (at: { stationId: string; sessionId: string }, x: Bindable) => x.stationId === at.stationId && idsOf(x).includes(at.sessionId);

/** `boundAgents` as the hub has them; empty while reading, and when not `wanted`. */
export function useBoundAgents(wanted = true): Map<string, string> {
  const [bound, setBound] = useState(() => new Map<string, string>());
  useEffect(() => {
    if (!wanted) {
      return undefined;
    }
    let live = true;
    void call("listMyAgents").then(r => {
      if (live && r.ok) {
        setBound(boundAgents(r.value.agents));
      }
    });
    return () => {
      live = false;
    };
  }, [wanted]);
  return bound;
}

/** The view the address asks for: a sort or a filter it doesn't know is left out. */
export function viewOf(params: URLSearchParams): View {
  return {
    q: params.get("q") ?? "",
    sort: AGENT_SORTS.find(s => s === params.get("sort")),
    show: AGENT_SHOWS.find(s => s === params.get("show")) ?? "all",
  };
}

/** The agents whose name, kind, label or workspaces contain the filter, among those `show` keeps. */
export function filtered(agents: MyAgent[], view: View): MyAgent[] {
  const needle = view.q.trim().toLowerCase();
  const found = (a: MyAgent) => [a.name, a.kind, a.label ?? "", ...a.workspaces.map(w => w.workspace)].some(x => x.toLowerCase().includes(needle));
  return agents.filter(a => (!needle || found(a)) && shows(a, view.show));
}

/** The forms over one agent (its id in the form's `agentId`), each calling `after` when the hub took it. */
export function agentForms(t: Copy, after: () => void): AgentForms {
  const agentId = (form: FormData) => ({ agentId: field(form, "agentId") });
  const inWorkspace = (form: FormData) => ({ ...agentId(form), workspaceId: field(form, "workspaceId") });
  return {
    reload: hubAction(t, form => call("reloadSession", { params: { session: field(form, "session") }, body: { station: field(form, "station") } }), after),
    newToken: hubAction(
      t,
      form => call("regenerateAgentToken", { params: agentId(form) }),
      after,
      r => ({ ok: true, secret: r.token }),
    ),
    revokeToken: hubAction(t, form => call("revokeAgentToken", { params: agentId(form) }), after),
    remove: hubAction(t, form => call("deleteAgent", { params: agentId(form) }), after),
    join: hubAction(
      t,
      form => call("addAgentToWorkspace", { params: { workspaceId: field(form, "workspaceId") }, body: { agent: field(form, "agentId") } }),
      after,
    ),
    leave: hubAction(t, form => call("removeAgentFromWorkspace", { params: inWorkspace(form) }), after),
    bind: hubAction(
      t,
      form => {
        const [station, session] = field(form, "session").split(" ");
        return call("bindAgent", { params: agentId(form), body: { session, station } });
      },
      after,
    ),
    unbind: hubAction(t, form => call("unbindAgent", { params: agentId(form) }), after),
  };
}

/** Makes an agent, in a workspace when one is picked; its token is shown once. */
export function makeAgent(t: Copy, after: () => void) {
  return async (_previous: AgentMade, form: FormData): Promise<AgentMade> => {
    const workspaceId = field(form, "workspaceId") || undefined;
    const r = await call("createAgent", { body: { name: field(form, "name").trim(), ...(workspaceId && { workspaceId }) } });
    if (!r.ok) {
      return { ok: false, error: hubRefusalText(t, r) };
    }
    after();
    return { ok: true, name: r.value.agent.name, token: r.value.token };
  };
}

/** Remembers the sort the person picked (#287). */
export async function rememberSort(sort: AgentSort): Promise<void> {
  await call("setAgentsSort", { body: { sort } });
}

/** The person's sessions as the hub lists them, for the bind picker (#82); null until they are read. */
export function useSessions(): ListSessionsOk["sessions"] | null {
  const [sessions, setSessions] = useState<ListSessionsOk["sessions"] | null>(null);
  useEffect(() => {
    let live = true;
    void call("listSessions").then(r => {
      if (live && r.ok) {
        setSessions(r.value.sessions);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  return sessions;
}

type Read = { agents: MyAgent[]; sort: AgentSort; workspaces: Workspace[] };

/** The page's state from the hub; the view, the selected agent and the open dialog from the address. */
export function useAgents(t: Copy) {
  const params = useSearchParams();
  const view = viewOf(params);
  const [read, setRead] = useState<Read>({ agents: [], sort: view.sort ?? "recent", workspaces: [] });
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound(n => n + 1), []);
  const asked = view.sort;
  useEffect(() => {
    let live = true;
    void Promise.all([call("listMyAgents", { query: asked ? { sort: asked } : {} }), call("listWorkspaces")]).then(([a, w]) => {
      if (live && a.ok) {
        setRead({ agents: a.value.agents, sort: a.value.sort, workspaces: w.ok ? w.value.workspaces : [] });
      }
    });
    return () => {
      live = false;
    };
  }, [asked, round]);
  const forms = useMemo(() => agentForms(t, again), [t, again]);
  const make = useMemo(() => makeAgent(t, again), [t, again]);
  const chosen = read.agents.find(a => a.id === params.get("id")) ?? null;
  return { view, ...read, chosen, opened: params.get("new"), forms, make, again };
}
