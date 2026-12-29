// Adding an issue from the Tasks page (Spanwire/web #95, WEB #149; Spanwire ADRs 0109 and 0120): what it asks of the hub.
import { call } from "@/client/hub";
import type { ListPluginIssuesOk, PickPluginIssueBody } from "@/client/hub-types";
import { GITHUB, type GithubDone } from "./github";

/** An open issue of a repository; its title and author are a stranger's words. */
export type OpenIssue = ListPluginIssuesOk["issues"][number];
/** An issue on a board: whether this put it there, else who did (null once they left), and the task's page. */
export type PickedIssue = { posted: boolean; by: string | null; path: string };

/** A refusal for no network, or a proxy's error page instead of the hub's answer. */
const UNREACHABLE = { ok: false, status: 0, error: "" } as const;

/** Whether the hub can list and pick issues: only one from before, which has no such operation and says 404, does not. */
export async function offersIssues(): Promise<boolean> {
  try {
    const r = await call("listPluginIssues", { params: { plugin: GITHUB } });
    return r.ok || r.status !== 404;
  } catch {
    // No answer says nothing about the hub's age; listing says what failed and offers a retry.
    return true;
  }
}

/** One page of a repository's open issues, for the workspace it feeds. A page can hold few or none and still have a next one. */
async function readPage(workspace: string, place: string, after: string | null): Promise<GithubDone<ListPluginIssuesOk>> {
  try {
    const r = await call("listPluginIssues", { params: { plugin: GITHUB }, query: after === null ? { place, workspace } : { place, workspace, after } });
    return r.ok ? { ok: true, ...r.value } : { ok: false, status: r.status, error: r.error };
  } catch {
    return UNREACHABLE;
  }
}

/** Reads every page, handing each one's issues to `found`, until there is no next one or nobody `wants` more. */
export async function readIssues(workspace: string, place: string, found: (issues: OpenIssue[]) => void, wants: () => boolean): Promise<GithubDone> {
  let after: string | null = null;
  do {
    const page: GithubDone<ListPluginIssuesOk> = await readPage(workspace, place, after);
    if (!page.ok) {
      return page;
    }
    if (wants()) {
      found(page.issues);
    }
    after = page.next;
  } while (after !== null && wants());
  return { ok: true };
}

/** Puts an issue on a workspace's board as the person's own task, or finds the one already there. */
export async function pickIssue(workspace: string, place: string, issue: string): Promise<GithubDone<PickedIssue>> {
  try {
    const body: PickPluginIssueBody = { workspace, place, issue };
    const r = await call("pickPluginIssue", { params: { plugin: GITHUB }, body });
    return r.ok ? { ok: true, posted: r.value.posted, by: r.value.by, path: r.value.task.path } : { ok: false, status: r.status, error: r.error };
  } catch {
    return UNREACHABLE;
  }
}
