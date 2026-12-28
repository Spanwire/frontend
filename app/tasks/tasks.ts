// The Tasks page's hook (#453, Spanwire ADR 0090, WEB #123): the person's workspaces and the board's — the one `?workspace=` names while
// the person is in it, else every workspace — its tasks live from /api/live/tasks, the person's stations and sessions live from
// /api/live/sessions (a holder's "needs you" is read there, never from the task), and adding a task. A hub without tasks makes the page
// say so, and nothing else breaks.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { follow, type StreamState } from "@/client/hub";
import { useSearchParams } from "@/client/navigation";
import type { SessionsList, StationView, TaskBoard, Workspace } from "@/client/types";
import { useTasksKnown } from "@/components/shell/has-tasks";
import { useWorkspaces } from "@/components/shell/person-workspaces";
import { postTask } from "./actions";

/** The stations a task may name: the person's own that send their sessions to Spanwire, by name. */
export const taskStations = (stations: StationView[]): StationView[] =>
  stations.filter(s => s.boundary === "connected").sort((a, b) => a.name.localeCompare(b.name));

/** The agent a task gets when none is chosen: the hub's default, offered as the empty choice. */
export const DEFAULT_AGENT = "claude-code";

/** The other agents those stations offer, each once, by name; the default is the empty choice, so it isn't listed twice. */
export function taskAgents(stations: StationView[]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const a of stations.flatMap(s => s.host?.agents ?? [])) {
    if (a.id !== DEFAULT_AGENT) {
      seen.set(a.id, a.name);
    }
  }
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** What adding a task takes: its text, and the station and the agent only when one was chosen (else any that fits); the workspace only when
 * the board shows every workspace and the form asked for it (WEB #123). */
export type TaskInput = { text: string; station: string; agent: string; workspace?: string };

/** The workspace the board shows: the one the address names while the person is in it, else their only one, else null — the board of every
 * workspace (WEB #123). With one workspace there is nothing to ask for when a task is added. */
export const shownWorkspace = (workspaces: Workspace[], asked: string | null): Workspace | null =>
  workspaces.find(w => w.id === asked) ?? (workspaces.length === 1 ? workspaces[0]! : null);

/** How long the board's stream may be down before the page says so, as the Stations page does. */
export const LOST_AFTER_MS = 20_000;

/** Whether a stream has been down for LOST_AFTER_MS. */
function useLost(state: StreamState, on: boolean) {
  const now = useRef(state);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    now.current = state;
  }, [state]);
  useEffect(() => {
    if (!on) {
      return undefined;
    }
    const check = setInterval(() => {
      setLost(now.current !== "live");
    }, LOST_AFTER_MS);
    return () => clearInterval(check);
  }, [on]);
  return lost && state !== "live";
}

/** A board's tasks, live: `workspace` a workspace's id, null for every workspace, undefined to ask for none yet; null until the first
 * arrive; `lost` once the stream has been down for 20 seconds. */
function useLiveTasks(workspace: string | null | undefined, on: boolean) {
  const [got, setGot] = useState<{ workspace: string | null; board: TaskBoard } | null>(null);
  const [state, setState] = useState<StreamState>("connecting");
  useEffect(() => {
    if (workspace === undefined || !on) {
      return undefined;
    }
    const show = (board: TaskBoard) => {
      setGot({ workspace: workspace ?? null, board });
    };
    return follow("/api/live/tasks", { tasks: show }, workspace ? { workspace } : {}, setState);
  }, [workspace, on]);
  const lost = useLost(state, workspace !== undefined && on);
  return { board: got && got.workspace === (workspace ?? null) ? got.board : null, lost };
}

/** The person's stations and sessions, live. */
export function useLiveStations(on: boolean) {
  const [list, setList] = useState<SessionsList>({ stations: [], sessions: [] });
  useEffect(() => {
    if (!on) {
      return undefined;
    }
    return follow("/api/live/sessions", { sessions: setList });
  }, [on]);
  return list;
}

/** A board's live tasks with the person's stations and sessions; `workspace` a workspace's id, null for every workspace, undefined to ask
 * for none yet; nothing is asked while `on` is false. */
function useBoard(workspace: string | null | undefined, on: boolean) {
  const { board, lost } = useLiveTasks(workspace, on);
  const { stations, sessions } = useLiveStations(on);
  const mine = useMemo(() => taskStations(stations), [stations]);
  return { board, lost, sessions, stations: mine, agents: taskAgents(mine) };
}

/** A workspace's board, live, with the person's stations and sessions, and adding a task to that workspace; nothing is asked while `on` is false. */
export function useWorkspaceTasks(workspace: string | undefined, on: boolean) {
  const board = useBoard(workspace, on);
  const add = useCallback(
    (input: TaskInput) => postTask({ text: input.text, workspace: workspace ?? "", station: input.station, agent: input.agent }),
    [workspace],
  );
  return { ...board, add };
}

/** What a workspace's board shows, and adding a task to it. */
export type WorkspaceTasks = ReturnType<typeof useWorkspaceTasks>;

/** The workspace id to follow for the shown workspace: its id, null for every workspace, undefined while the workspaces are still being
 * asked for (WEB #123). */
export function followId(shown: Workspace | null | undefined): string | null | undefined {
  if (shown === undefined) {
    return undefined;
  }
  return shown?.id ?? null;
}

/**
 * What the Tasks page shows (WEB #123): the board of the workspace the address names while the person is in it, else of every workspace —
 * `workspace` is that one, null for every workspace, undefined while the workspaces are still being asked for. Adding a task goes to the
 * workspace the form names, else to the one the board shows.
 */
export function useTasks() {
  const params = useSearchParams();
  const available = useTasksKnown();
  const workspaces = useWorkspaces();
  const shown = workspaces ? shownWorkspace(workspaces, params.get("workspace")) : undefined;
  const board = useBoard(followId(shown), available === true);
  const add = useCallback((input: TaskInput) => postTask({ ...input, workspace: input.workspace ?? shown?.id ?? "" }), [shown]);
  return { available, workspaces, workspace: shown, ...board, add };
}
