// The repositories a person and the GitHub App both reach (Spanwire/web #94): read for the Account page's connection and for a workspace's
// Settings alike.
import { call } from "@/client/hub";
import { ask, GITHUB } from "./github";

/** The repositories the person and the App both reach and where to give the App more, or the hub's refusal. */
export type GithubPlaces = { ok: true; places: string[]; installUrl: string | null } | { ok: false; status: number; error: string };

/** The repositories to choose from; the plugin asks GitHub for them, which can take a while. */
export async function readPlaces(): Promise<GithubPlaces> {
  const r = await ask(call("listPluginPlaces", { params: { plugin: GITHUB } }));
  return r.ok ? { ok: true, places: r.value.places.map(p => p.place), installUrl: r.value.installUrl } : { ok: false, status: r.status, error: r.error };
}
