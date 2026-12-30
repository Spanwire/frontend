// The Workspaces page's inspector (WorkspacesView.tsx): the selected workspace, who is in it, sharing it, deleting it by typing its name,
// and the way to its Settings page (#120).
import Link from "@/components/Link";
import type { Workspace } from "@/client/types";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import type { Copy } from "@/components/copy";
import { ACTION_ICONS, Icon, MARK_ICONS } from "@/components/icons";
import { INSPECTOR_LABEL } from "@/components/shell/side";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { insightsHref } from "@/app/insights/filter";
import { settingsHref } from "./workspace-settings";

/** An agent in the workspace, with whose it is. */
export type WorkspaceAgent = { id: string; name: string; person: string };
/** A person in the workspace: their role, and whether they are in it directly rather than through the organization. */
export type WorkspaceMember = { personId: string; handle: string; role: "admin" | "member"; direct: boolean };

/** A role in words. */
export function roleName(role: string, t: Copy): string {
  return role === "admin" ? t.workspacesPage.admin : t.workspacesPage.member;
}

/** The mark that someone from another company is in the workspace. */
export function OtherCompany({ t }: { t: Copy }) {
  return (
    <Badge variant="warning">
      <Icon icon={MARK_ICONS.otherCompany} />
      {t.shell.otherCompany}
    </Badge>
  );
}

/** The workspace's marks: the person's role, its organization, restricted, and shared with another company. Also on the Settings page. */
export function WorkspaceBadges({ w, shared, t }: { w: Workspace; shared: boolean; t: Copy }) {
  const p = t.workspacesPage;
  return (
    <>
      <Badge variant="outline">{`${p.role}: ${roleName(w.role, t)}`}</Badge>
      <Badge variant="neutral">{w.org}</Badge>
      {w.restricted && <Badge variant="neutral">{p.restricted}</Badge>}
      {shared && <OtherCompany t={t} />}
    </>
  );
}

/** One member: the handle, the role in words, and whether the workspace is shared with them directly. Also on the Settings page. */
export function MemberLine({ m, t }: { m: WorkspaceMember; t: Copy }) {
  return (
    <li className="tabular-nums text-data">
      {m.handle} <span className="text-muted-foreground">{`${roleName(m.role, t)}${m.direct ? ` · ${t.workspacesPage.direct}` : ""}`}</span>
    </li>
  );
}

/** An agent's name with its owner. Also on the Settings page. */
export function AgentName({ a }: { a: WorkspaceAgent }) {
  return (
    <>
      {a.name} <span className="text-muted-foreground">{`(${a.person})`}</span>
    </>
  );
}

function Head({ w, shared, t }: { w: Workspace; shared: boolean; t: Copy }) {
  const p = t.workspacesPage;
  return (
    <div>
      <p className="pb-1.5 tabular-nums text-label font-medium tracking-[0.08em] text-faint uppercase">{p.colName}</p>
      <h2 className="text-base leading-tight font-semibold break-words">{w.name}</h2>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <WorkspaceBadges w={w} shared={shared} t={t} />
      </div>
    </div>
  );
}

function AgentsIn({ agents, t }: { agents: WorkspaceAgent[]; t: Copy }) {
  const p = t.workspacesPage;
  return (
    <div className="grid gap-1 text-sm">
      <span className={INSPECTOR_LABEL}>{p.agentsIn}</span>
      {agents.length ? (
        <ul className="grid gap-1">
          {agents.map(a => (
            <li key={a.id} className="tabular-nums text-data">
              <AgentName a={a} />
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-muted-foreground">{p.noAgents}</span>
      )}
    </div>
  );
}

function People({ agents, members, t }: { agents: WorkspaceAgent[]; members: WorkspaceMember[]; t: Copy }) {
  const p = t.workspacesPage;
  return (
    <>
      <AgentsIn agents={agents} t={t} />
      <div className="grid gap-1 text-sm">
        <span className={INSPECTOR_LABEL}>{p.members}</span>
        <ul className="grid gap-1">
          {members.map(m => (
            <MemberLine key={m.personId} m={m} t={t} />
          ))}
        </ul>
      </div>
    </>
  );
}

/** Inviting someone to the workspace by address, as a member or an admin. Also on the workspace's Settings page (#120). */
export function InviteToWorkspace({ workspaceId, t, inviteSomeone }: { workspaceId: string; t: Copy; inviteSomeone: FormAction }) {
  const p = t.workspacesPage;
  return (
    <ActionForm action={inviteSomeone} submit={p.invite} icon="send" failed={t.failed} className="grid gap-2">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="done" value={p.invited} />
      <Label>
        {p.email}
        <Input name="email" type="email" required />
      </Label>
      <Label>
        {p.roleLabel}
        <NativeSelect name="role">
          <NativeSelectOption value="member">{p.member}</NativeSelectOption>
          <NativeSelectOption value="admin">{p.admin}</NativeSelectOption>
        </NativeSelect>
      </Label>
    </ActionForm>
  );
}

/** Deleting the workspace, asked twice and only once its name is typed. Also on the workspace's Settings page (#120). */
export function DeleteWorkspace({ workspaceId, t, removeWorkspace }: { workspaceId: string; t: Copy; removeWorkspace: FormAction }) {
  const p = t.workspacesPage;
  return (
    <ActionForm
      action={removeWorkspace}
      submit={p.deleteWorkspace}
      icon="delete"
      failed={t.failed}
      confirm={p.deleteConfirm}
      cancel={p.cancel}
      danger
      className="grid gap-2"
    >
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="done" value={p.deleted} />
      <Label>
        {p.typeName}
        <Input name="confirmName" required autoComplete="off" />
      </Label>
    </ActionForm>
  );
}

/** What an admin of the workspace may do here: invite someone, and delete it. */
function AdminForms({ workspaceId, t, forms }: { workspaceId: string; t: Copy; forms: InspectorForms }) {
  return (
    <div className="grid gap-3 border-t border-border pt-3">
      <InviteToWorkspace workspaceId={workspaceId} t={t} inviteSomeone={forms.invite} />
      <DeleteWorkspace workspaceId={workspaceId} t={t} removeWorkspace={forms.remove} />
    </div>
  );
}

/** What an admin's forms do. */
export type InspectorForms = { invite: FormAction; remove: FormAction };

type InspectorProps = {
  w: Workspace;
  t: Copy;
  shared: boolean;
  agents: WorkspaceAgent[];
  members: WorkspaceMember[];
  forms: InspectorForms;
  hasInsights?: boolean;
};

/** The selected workspace: its facts, the way into it, who is in it, and for an admin inviting someone and deleting it. With `hasInsights`, a second way into its Insights. */
export function WorkspaceInspector({ w, t, shared, agents, members, forms, hasInsights }: InspectorProps) {
  return (
    <div className="flex flex-col gap-4" data-testid="inspector">
      <Head w={w} shared={shared} t={t} />
      <Button asChild variant="secondary">
        <Link href={`/?workspace=${w.id}`}>
          <Icon icon={ACTION_ICONS.to} />
          {t.workspacesPage.open}
        </Link>
      </Button>
      <Button asChild variant="secondary">
        <Link href={settingsHref(w.id)}>
          <Icon icon={ACTION_ICONS.settings} />
          {t.workspacesPage.settings}
        </Link>
      </Button>
      {hasInsights && (
        <Button asChild variant="secondary">
          <Link href={insightsHref({ q: "", workspace: w.id })}>
            <Icon icon={ACTION_ICONS.to} />
            {t.insights.openInInsights}
          </Link>
        </Button>
      )}
      <People agents={agents} members={members} t={t} />
      {w.role === "admin" && <AdminForms workspaceId={w.id} t={t} forms={forms} />}
    </div>
  );
}
