// What an agent may do for its person on sessions, and what it did (Spanwire #289, ADR 0110): the switches of its settings, each saved as
// it is changed, and the log of its calls, a page at a time, from the hub.
import { useCallback, useEffect, useState } from "react";
import { call, type Answer, type Refusal } from "@/client/hub";
import type { ListAgentCallsOk, SetAgentGrantsBody, SetAgentGrantsOk } from "@/client/hub-types";
import type { AgentCall, AgentGrants } from "@/client/types";
import type { Copy } from "@/components/copy";
import { hubRefusalText } from "@/components/failure";
import { useToast } from "@/components/shell/Toasts";

/** The switches, in the order the settings show them. */
export const GRANTS = ["start", "read", "answer", "stop"] as const;
/** One of the switches. */
export type GrantName = (typeof GRANTS)[number];

/** Whether the switch is on. */
export const isOn = (g: AgentGrants, name: GrantName): boolean => g[name] !== false && g[name] !== "off";

/** The change that turns a switch on or off; one that names sessions starts with the agent's own, the narrower choice. */
export function turned(name: GrantName, on: boolean): SetAgentGrantsBody {
  if (name === "start") {
    return { start: on };
  }
  return { [name]: on ? "own" : "off" };
}

/** A station of the person's, as the switch names it. */
export type Station = { id: string; name: string };

/** The ids as a change takes them: a non-empty list, since the hub refuses an empty one; null for none. */
const idsBody = (ids: string[]): SetAgentGrantsBody | null => {
  const [first, ...rest] = ids;
  return first === undefined ? null : { start: true, startStations: [first, ...rest] };
};

/** The change a click on "all stations" sends: all, also ones added later, or the ids of the stations as they are now. */
export const allStationsBody = (checked: boolean, stations: Station[]): SetAgentGrantsBody | null =>
  checked ? { start: true, startStations: null } : idsBody(stations.map(s => s.id));

/** The change a click on one station sends: the list the agent has now, with that station added or taken out. */
export const oneStationBody = (listed: Station[], id: string, checked: boolean): SetAgentGrantsBody | null => {
  const others = listed.map(s => s.id).filter(x => x !== id);
  return idsBody(checked ? [...others, id] : others);
};

/** The stations a saved change makes the grants show, before the hub answers: named by their ids until it does. */
const startStationsAfter = (g: AgentGrants, change: SetAgentGrantsBody): AgentGrants["startStations"] => {
  if (change.start === false) {
    return null;
  }
  if (change.startStations === undefined) {
    return g.startStations;
  }
  return change.startStations?.map(id => ({ id, name: id })) ?? null;
};

/** The grants as a saved change makes them show before the hub answers. */
export function withChange(g: AgentGrants, change: SetAgentGrantsBody): AgentGrants {
  return { ...g, ...change, startStations: startStationsAfter(g, change) };
}

/** The person's stations as the hub has them, or undefined when it refuses. */
export const readStations = (): Promise<Station[] | undefined> =>
  call("listSessions").then(r => (r.ok ? r.value.stations.map(({ id, name }) => ({ id, name })) : undefined));

/** The person's stations, read once when the caller shows; undefined until they are read. */
export function useStations(): Station[] | undefined {
  const [stations, setStations] = useState<Station[] | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void readStations().then(s => live && s && setStations(s));
    return () => {
      live = false;
    };
  }, []);
  return stations;
}

/** Saves a change; the answer has all the agent's grants as they are now. */
const saveGrants = (agentId: string, change: SetAgentGrantsBody): Promise<Answer<SetAgentGrantsOk>> =>
  call("setAgentGrants", { params: { agentId }, body: change });

/** Saves one change; resolves with the hub's refusal, null once it is saved. */
export type GrantSaver = (change: SetAgentGrantsBody) => Promise<Refusal | null>;

/**
 * Saves an agent's grants, one change after the other in the order they were made. A change shows at once; after the last one waiting,
 * what the hub has shows, so a refused change goes back.
 */
export function grantSaver(agentId: string, first: AgentGrants, show: (g: AgentGrants) => void): GrantSaver {
  let hubs = first;
  let shown = first;
  let waiting = 0;
  let queue: Promise<unknown> = Promise.resolve();
  const send = async (change: SetAgentGrantsBody) => {
    const r = await saveGrants(agentId, change);
    if (r.ok) {
      hubs = r.value.grants;
    }
    waiting--;
    if (!waiting) {
      shown = hubs;
      show(shown);
    }
    return r.ok ? null : r;
  };
  return change => {
    waiting++;
    shown = withChange(shown, change);
    show(shown);
    const sent = queue.then(() => send(change));
    queue = sent;
    return sent;
  };
}

/** Whether a change switches on a right, which adds tools: a running session has them only once reloaded. One switched off holds at once. */
export const addsTools = (from: AgentGrants, to: SetAgentGrantsBody) =>
  (to.start === true && !from.start) || (["read", "answer", "stop"] as const).some(k => (to[k] ?? "off") !== "off" && from[k] === "off");

/** The agent's switches as they show now, and changing them; `after` reads the page again once a change is saved. */
export function useGrants(agentId: string, first: AgentGrants, after: (added: boolean) => void, t: Copy) {
  const [grants, setGrants] = useState(first);
  const [save] = useState(() => grantSaver(agentId, first, setGrants));
  const say = useToast();
  const change = async (to: SetAgentGrantsBody) => {
    const added = addsTools(grants, to);
    const refused = await save(to);
    if (refused) {
      say(false, `${t.failed} ${hubRefusalText(t, refused)}`);
      return;
    }
    say(true, t.agentGrants.saved);
    after(added);
  };
  return { grants, change };
}

const PAGE_SIZE = 20;

/** A page of what the agent did, newest first: the calls older than `before`, the newest without it. */
export const readCalls = (agentId: string, before?: number): Promise<Answer<ListAgentCallsOk>> =>
  call("listAgentCalls", { query: { agent: agentId, limit: PAGE_SIZE, ...(before !== undefined && { before }) } });

/** The log as it shows: null until it is read, or the hub's refusal. */
export type CallLog = { calls: AgentCall[]; more: boolean } | { error: string } | null;

/** The agent's log, a page at a time: the page shown, whether it is an older one, and going to older ones and back to the newest. */
export function useCalls(agentId: string, t: Copy) {
  const [before, setBefore] = useState<number | undefined>(undefined);
  const [log, setLog] = useState<CallLog>(null);
  useEffect(() => {
    let live = true;
    void readCalls(agentId, before).then(r => live && setLog(r.ok ? r.value : { error: hubRefusalText(t, r) }));
    return () => {
      live = false;
    };
  }, [agentId, before, t]);
  const older = useCallback((id: number) => setBefore(id), []);
  const newest = useCallback(() => setBefore(undefined), []);
  return { log, paged: before !== undefined, older, newest };
}

/** Where a call's session is: its page; null when the call was about none, or its station is gone. */
export const callHref = (c: Pick<AgentCall, "station" | "session">): string | null =>
  c.station?.id && c.session ? `/sessions/${encodeURIComponent(c.station.id)}/${encodeURIComponent(c.session.id)}` : null;

/** What a call was, in the reader's language; a tool this copy doesn't know yet by its name. */
export const callText = (c: Pick<AgentCall, "tool">, t: Copy["agentGrants"]): string => (t.tools as Record<string, string>)[c.tool] ?? c.tool;
