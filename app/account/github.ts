// GitHub on the Account page (Spanwire/web #94; Spanwire ADRs 0109 and 0120): what the card reads of the hub's plugin operations, and what
// its buttons ask of them. An installation without the plugin lists no connection for it, and then there is nothing to show.
import { call } from "@/client/hub";
import type { ListPluginsOk, StartPluginConnectionBody } from "@/client/hub-types";

// The hub's types want at least one workspace; the card only asks with one ticked, and the hub checks it.

/** The plugin's name at the hub. */
export const GITHUB = "github";

/** The plugin as an operator sees it: its state and whether the App is set up (null: it can't say). */
export type GithubSetup = ListPluginsOk["plugins"][number];
/** What the card shows: the person's connection, the set-up (only for an operator), and the workspaces to choose from. */
export type GithubRead = {
  connected: boolean;
  workspaces: string[];
  places: string[];
  setup: GithubSetup | null;
  choices: { id: string; name: string }[];
};
/** The repositories the person and the App both reach and where to give the App more, or the hub's refusal. */
export type GithubPlaces = { ok: true; places: string[]; installUrl: string | null } | { ok: false; status: number; error: string };
/** An action's end: done, or the hub's refusal. */
export type GithubDone<T = object> = ({ ok: true } & T) | { ok: false; status: number; error: string };

/** The card's read; null when this installation has no GitHub plugin, or the hub can't say. */
export async function readGithub(): Promise<GithubRead | null> {
  const connections = await call("listPluginConnections");
  const connection = connections.ok ? connections.value.connections.find(c => c.plugin === GITHUB) : undefined;
  if (!connection) {
    return null;
  }
  const [plugins, workspaces] = await Promise.all([call("listPlugins"), call("listWorkspaces")]);
  return {
    connected: connection.connected,
    workspaces: connection.workspaces,
    places: connection.places,
    setup: (plugins.ok && plugins.value.plugins.find(p => p.name === GITHUB)) || null,
    choices: workspaces.ok ? workspaces.value.workspaces.map(({ id, name }) => ({ id, name })) : [],
  };
}

/** The repositories to choose from; the plugin asks GitHub for them, which can take a while. */
export async function readPlaces(): Promise<GithubPlaces> {
  const r = await call("listPluginPlaces", { params: { plugin: GITHUB } });
  return r.ok ? { ok: true, places: r.value.places.map(p => p.place), installUrl: r.value.installUrl } : { ok: false, status: r.status, error: r.error };
}

/** Starts making the App: the form this browser posts to GitHub. */
export async function startSetup(organization: string): Promise<GithubDone<{ url: string; fields: Record<string, string> }>> {
  const name = organization.trim();
  const r = await call("startPluginSetup", { params: { plugin: GITHUB }, body: name ? { organization: name } : {} });
  return r.ok ? { ok: true, ...r.value } : { ok: false, status: r.status, error: r.error };
}

/** Starts connecting: the address this browser opens to sign in at GitHub. */
export async function startConnection(workspaces: string[]): Promise<GithubDone<{ url: string }>> {
  const r = await call("startPluginConnection", { params: { plugin: GITHUB }, body: { workspaces: workspaces as StartPluginConnectionBody["workspaces"] } });
  return r.ok ? { ok: true, url: r.value.url } : { ok: false, status: r.status, error: r.error };
}

/** Saves the chosen repositories and workspaces. */
export async function saveChoice(places: string[], workspaces: string[]): Promise<GithubDone> {
  const r = await call("choosePluginPlaces", {
    params: { plugin: GITHUB },
    body: { places, workspaces: workspaces as StartPluginConnectionBody["workspaces"] },
  });
  return r.ok ? { ok: true } : { ok: false, status: r.status, error: r.error };
}

/** Ends the person's connection. */
export async function disconnect(): Promise<GithubDone> {
  const r = await call("disconnectPlugin", { params: { plugin: GITHUB } });
  return r.ok ? { ok: true } : { ok: false, status: r.status, error: r.error };
}

/** Posts `fields` to `url` as a form, as GitHub's App manifest wants it; the browser leaves the page. */
export function postForm(url: string, fields: Record<string, string>): void {
  const form = document.createElement("form");
  form.method = "post";
  form.action = url;
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.append(input);
  }
  document.body.append(form);
  form.submit();
}

/** Which step the browser came back from, and how it ended. */
export type GithubReturn = { step: "setup" | "connect"; result: "done" | "failed" | "refused" };

/** What a return's address says (`?plugin=github&setup=done`, or `connect=`), or null for any other address. */
export function returnOf(params: URLSearchParams): GithubReturn | null {
  if (params.get("plugin") !== GITHUB) {
    return null;
  }
  for (const step of ["setup", "connect"] as const) {
    const result = params.get(step);
    if (result === "done" || result === "failed" || result === "refused") {
      return { step, result };
    }
  }
  return null;
}
