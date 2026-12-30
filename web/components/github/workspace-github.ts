// GitHub in a workspace's Settings (Spanwire/web #94; Spanwire ADRs 0109 and 0120): what it reads of the hub's plugin operations, and what
// saving asks. An installation without the plugin lists no connection for it, and then there is nothing to show.
import { call } from "@/client/hub";
import { ask, GITHUB, type GithubDone } from "./github";

/** What a read found: the connection, none (no plugin here), or that it couldn't be read. */
export type WorkspaceAnswer = WorkspaceRead | null | "unreadable";

/** What the part shows: whether the person is connected, and the repositories that feed the workspace now. */
export type WorkspaceRead = { connected: boolean; feeds: string[] };

/** The workspace's id in an address like `/workspaces/<id>/settings`, or "" for any other. */
export function workspaceOfPath(path: string): string {
  const match = /^\/workspaces\/([^/]+)\/settings\/?$/.exec(path);
  return match ? decodeURIComponent(match[1]) : "";
}

/**
 * The read; null when this installation has no GitHub plugin (a hub from before plugins has no such operation). What can't be read stays as
 * it was in `last`: a hub that doesn't answer for a moment neither takes the part away nor empties it; without a `last`, it is "unreadable".
 */
export async function readWorkspace(workspace: string, last: WorkspaceRead | null = null): Promise<WorkspaceAnswer> {
  const connections = await ask(call("listPluginConnections"));
  if (!connections.ok) {
    if (connections.status === 404) {
      return null;
    }
    return last ?? "unreadable";
  }
  const connection = connections.value.connections.find(c => c.plugin === GITHUB);
  if (!connection) {
    return null;
  }
  if (!connection.connected) {
    return { connected: false, feeds: [] };
  }
  const fed = await ask(call("listWorkspacePluginPlaces", { params: { workspace, plugin: GITHUB } }));
  if (fed.ok) {
    return { connected: true, feeds: fed.value.places };
  }
  return last ?? { connected: true, feeds: connection.feeds.find(f => f.workspace === workspace)?.places ?? [] };
}

/** Saves which repositories feed the workspace; this replaces the earlier list. */
export async function saveFeeds(workspace: string, places: string[]): Promise<GithubDone<{ places: string[] }>> {
  const r = await ask(call("chooseWorkspacePluginPlaces", { params: { workspace, plugin: GITHUB }, body: { places } }));
  return r.ok ? { ok: true, places: r.value.places } : { ok: false, status: r.status, error: r.error };
}
