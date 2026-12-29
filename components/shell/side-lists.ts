// The side bar's lists (ADR 0059), from the person's sessions and chats as the hub's live streams give them: the sessions by state, the
// newest move first, then the chats that are not a session's.
import type { DoorSession, LocalStation } from "@/client/local";
import type { Conversation, SessionView } from "@/client/types";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { HELD_ID, heldOf } from "@/app/sessions/local-approve";
import { localHrefOf, needsYou, offHubSessions } from "@/app/sessions/local-take-over";
import { doorOf } from "@/app/sessions/joined-stations";
import { sessionHref } from "@/app/sessions/session-text";
import { isWorker, waitsOnPerson } from "@/app/sessions/started-from";
import type { Place } from "./nav";
import type { SideGroups, SideItem } from "./SideLists";

/** The side bar's groups, and where New session goes. */
export type SideLists = { groups: SideGroups; newSession: string };

/** What a session's row shows at its end: waiting on the person, unsaved work, working, or nothing. */
function markOf(x: SessionView): SideItem["mark"] {
  if (x.state === "needs_you") {
    return "waits";
  }
  if (x.state === "unsaved") {
    return "unsaved";
  }
  return x.state === "working" ? "working" : undefined;
}

/** When a session last moved: its state's start, else its own. */
const movedAt = (x: SessionView) => Date.parse(x.statusSince ?? x.startedAt ?? "") || 0;

/** A chat as a side bar row: the agent it is with, a dot while something in it is unread. */
const chatItem = (c: Conversation): SideItem => ({
  href: `/messages?with=${encodeURIComponent(c.key)}`,
  name: c.agent,
  kind: "chat",
  mark: c.unread ? "unread" : undefined,
});

/** Which of the side bar's groups a session is in, by its state. */
function groupOf(x: SessionView): Exclude<keyof SideGroups, "chats" | "elsewhere"> {
  if (x.state === "needs_you" || x.state === "unsaved") {
    return "needsYou";
  }
  if (x.state === "working") {
    return "working";
  }
  return x.state === "stopped" ? "stopped" : "idle";
}

/** Whether an agent is in a workspace (#122): one of the workspaces it is in is that one. */
const inWorkspace = (places: { id: string }[] | null | undefined, workspace: string): boolean => !!places?.some(w => w.id === workspace);

/** Whether a session has a row: not archived (#337), and the person's own, not a worker another session started (#151); a worker that
 * waits on the person keeps its row under Needs you, so it is never out of reach. */
const listed = (x: SessionView, all: SessionView[]) => !x.archived && (waitsOnPerson(x) || !isWorker(x, all));

/** The sessions to their groups, newest move first; an archived session (#337) and a worker (#151) are out of every group, and with a
 * workspace chosen only the sessions whose agent is in it, Needs you staying whole (#122). */
function addSessions(groups: SideGroups, sessions: SessionView[], t: Copy, chosen: string | null): void {
  for (const x of sessions.filter(s => listed(s, sessions)).sort((a, b) => movedAt(b) - movedAt(a))) {
    const group = groupOf(x);
    const outside = !!chosen && group !== "needsYou" && !inWorkspace(x.agentWorkspaces, chosen);
    (outside ? groups.elsewhere! : groups[group]).push({
      href: sessionHref(x),
      name: x.label,
      kind: "session",
      mark: markOf(x),
      label: t.sessions[`state_${x.state}`],
      terminal: x.kind !== "driven",
    });
  }
}

/** A session of this machine that needs the person, as a Needs you row marked as local (#366): read only from its door. */
function localItem(station: string, x: DoorSession, t: Copy, hubId: string | null): SideItem {
  const state = x.state === "unsaved" ? "unsaved" : "needs_you";
  return {
    href: localHrefOf(station, x, hubId),
    name: x.name || x.shortId,
    kind: "session",
    mark: state === "unsaved" ? "unsaved" : "waits",
    label: t.sessions[`state_${state}`],
    terminal: x.kind !== "driven",
    local: true,
  };
}

/** A send held for the person's approval (#378), under Needs you: to the list of them on the Stations page. */
function heldItem(agent: string, t: Copy): SideItem {
  return {
    href: `/sessions#${HELD_ID}`,
    name: fill(t.sessions.heldNeedsYou, { agent }),
    kind: "session",
    mark: "waits",
    label: t.sessions.heldTitle,
    local: true,
  };
}

/** A station of the hub as the side bar sees it: enough to join this machine's doors with their rows (#130). */
type HubStation = { id: string; online: boolean; tokenPrefix?: string | null };

/** The hub's id of this machine's station `name`, when the hub has a row for its door. */
function hubIdOf(stations: HubStation[], doors: LocalStation[] | null, name: string): string | null {
  return stations.find(s => doorOf(s, doors)?.name === name)?.id ?? null;
}

/**
 * The side bar's lists from the person's sessions and chats; in Spanwire's app with this machine's sessions that need the person under Needs
 * you, those the hub doesn't have (`doors`). With a workspace chosen (`chosen`, #122), Working, Idle, Stopped and Chats list only what is in
 * it; Needs you always lists everything, and what is left out stays at hand for the pins.
 */
export function sideLists(
  sessions: SessionView[],
  chats: Conversation[],
  stations: HubStation[],
  t: Copy,
  doors: LocalStation[] | null = null,
  chosen: string | null = null,
): SideLists {
  const groups: SideGroups = { needsYou: [], working: [], idle: [], stopped: [], chats: [], elsewhere: [] };
  addSessions(groups, sessions, t, chosen);
  for (const { held } of heldOf(doors)) {
    groups.needsYou.push(heldItem(held.agent, t));
  }
  for (const { station, x } of offHubSessions(doors).filter(({ x }) => needsYou(x))) {
    groups.needsYou.push(localItem(station, x, t, hubIdOf(stations, doors, station)));
  }
  for (const c of chats.filter(x => !x.session).sort((a, b) => (Date.parse(b.last.at) || 0) - (Date.parse(a.last.at) || 0))) {
    const outside = !!chosen && !inWorkspace(c.agentInfo?.workspaces, chosen);
    (outside ? groups.elsewhere! : groups.chats).push(chatItem(c));
  }
  return { groups, newSession: newSessionOf(stations, doors) };
}

/**
 * Where New → Session goes: the start form on the first online station's tab; in Spanwire's app without one, the start form on the page of
 * every station, which has this machine's stations (#364); else adding a station.
 */
function newSessionOf(stations: HubStation[], doors: LocalStation[] | null): string {
  const online = stations.find(s => s.online);
  if (online) {
    return `/sessions/${encodeURIComponent(online.id)}?start=session`;
  }
  return doors?.some(s => s.door === "open") ? "/sessions?start=session" : "/sessions?add=station";
}

/** The address of what is open, so the side bar marks its row: a session's page. */
export const hereOf = (p: Place) =>
  p.stationId && p.sessionId ? `/sessions/${encodeURIComponent(p.stationId)}/${encodeURIComponent(p.sessionId)}` : undefined;
