// The workspace's Settings page's hook (#120, ADR 0073): the workspace itself with its people and its agents, the person's own agents
// (to know which of the workspace's agents are theirs, and which of theirs can still join), the marks, and the page's forms — inviting
// and deleting from the Workspaces page, putting an agent in and taking one out from the Agents page — each reading the page again.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "@/client/navigation";
import { call, pick } from "@/client/hub";
import type { MyAgent, Workspace, WorkspaceMember } from "@/client/types";
import type { FormAction } from "@/components/ActionForm";
import type { Copy } from "@/components/copy";
import { agentForms } from "../agents/agents";
import { workspaceActions } from "./workspaces";
import type { WorkspaceAgent } from "./WorkspaceInspector";

/** The parts of the settings page, in the order its nav shows them. */
export const PARTS = ["general", "members", "integrations"] as const;

/** One part of the settings page. */
export type Part = (typeof PARTS)[number];

/** The settings address of a workspace's part; General is the address without a part. */
export function settingsHref(workspaceId: string, part: Part = "general"): string {
  return part === "general" ? `/workspaces/${workspaceId}/settings` : `/workspaces/${workspaceId}/settings?part=${part}`;
}

/** The part the address asks for; a part it doesn't know is General. */
export function partOf(params: URLSearchParams): Part {
  const part = params.get("part");
  return PARTS.find(p => p === part) ?? "general";
}

/** What the page reads: the workspace (null when there is none the person may see), its people and agents, the person's own agents, and whether someone from another company is in it. */
export type SettingsRead = {
  workspace: Workspace | null;
  members: WorkspaceMember[];
  agents: WorkspaceAgent[];
  myAgents: MyAgent[];
  shared: boolean;
};

/** The page's read: the workspace among the person's, its people and agents, the person's own agents, and the marks. */
export async function readSettings(id: string): Promise<SettingsRead> {
  const [w, m, a, mine, marks] = await Promise.all([
    call("listWorkspaces"),
    call("listWorkspaceMembers", { params: { workspaceId: id } }),
    call("listWorkspaceAgents", { params: { workspaceId: id } }),
    call("listMyAgents"),
    call("listWorkspaceMarks"),
  ]);
  const { otherCompany = [] } = marks.ok ? marks.value : {};
  return {
    workspace: pick(w, v => v.workspaces.find(x => x.id === id) ?? null, null),
    members: pick(m, v => v.members, []),
    agents: pick(a, v => v.agents, []).map(x => ({ id: x.id, name: x.name, person: x.person })),
    myAgents: pick(mine, v => v.agents, []),
    shared: otherCompany.includes(id),
  };
}

/** The names of an agent's workspaces other than this one, for the "also in …" line. */
export function otherWorkspaces(agent: MyAgent, workspaceId: string): string[] {
  return agent.workspaces.filter(w => w.workspaceId !== workspaceId).map(w => w.workspace);
}

/** The person's agents that are not in the workspace yet, for the "Add an agent" pick; those in no workspace are among them. */
export function addableAgents(myAgents: MyAgent[], workspaceId: string): MyAgent[] {
  return myAgents.filter(a => !a.workspaces.some(w => w.workspaceId === workspaceId));
}

/** What the settings page's forms do: inviting and deleting from the Workspaces page, putting one of the person's agents in and taking one out from the Agents page. */
export type SettingsActions = { invite: FormAction; remove: FormAction; join: FormAction; leave: FormAction };

/** The page's forms, each calling `after` when the hub took it. */
export function settingsActions(t: Copy, after: () => void): SettingsActions {
  const { invite, remove } = workspaceActions(t, after);
  const { join, leave } = agentForms(t, after);
  return { invite, remove, join, leave };
}

/** Deleting the workspace takes the person to the workspaces page, once the hub took it. */
function deleteAndLeave(remove: FormAction, router: ReturnType<typeof useRouter>): FormAction {
  return async (prev, form) => {
    const r = await remove(prev, form);
    if (r?.ok) {
      router.push("/workspaces");
    }
    return r;
  };
}

/** The settings page's state from the hub: the part the address names, the read (null until it comes), and the page's forms; deleting takes the person to the workspaces page. */
export function useWorkspaceSettings(t: Copy, id: string) {
  const router = useRouter();
  const params = useSearchParams();
  const part = partOf(params);
  const [read, setRead] = useState<SettingsRead | null>(null);
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound(n => n + 1), []);
  useEffect(() => {
    let live = true;
    void readSettings(id).then(r => {
      if (live) {
        setRead(r);
      }
    });
    return () => {
      live = false;
    };
  }, [id, round]);
  const forms = useMemo(() => {
    const f = settingsActions(t, again);
    return { ...f, remove: deleteAndLeave(f.remove, router) };
  }, [t, again, router]);
  return { part, read, forms };
}
