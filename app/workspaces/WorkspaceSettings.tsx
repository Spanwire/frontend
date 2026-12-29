// The workspace's Settings page (#120): General, Members and Integrations — the part the address names — over the workspace's hook
// (workspace-settings.ts): its facts, its people and its agents, and the forms an admin or the agent's owner may use.
import type { Language } from "@/client/language";
import { usePathname } from "@/client/navigation";
import type { MyAgent, Workspace, WorkspaceMember } from "@/client/types";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import { copyFor, type Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { NAV_ICONS } from "@/components/icons";
import Link from "@/components/Link";
import { Page } from "@/components/shell/AppShell";
import { useToasted } from "@/components/toasted";
import { AppShell } from "@/components/shell/Shell";
import { WorkspaceGithub } from "@/components/github/WorkspaceGithub";
import { workspaceOfPath } from "@/components/github/workspace-github";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { AgentName, DeleteWorkspace, InviteToWorkspace, MemberLine, WorkspaceBadges, type WorkspaceAgent } from "./WorkspaceInspector";
import {
  addableAgents,
  otherWorkspaces,
  PARTS,
  settingsHref,
  useWorkspaceSettings,
  type Part,
  type SettingsActions,
  type SettingsRead,
} from "./workspace-settings";

/** Each part's word in the nav, in the copy's words. */
const PART_WORDS: Record<Part, (t: Copy) => string> = {
  general: t => t.workspacesPage.partGeneral,
  members: t => t.workspacesPage.partMembers,
  integrations: t => t.workspacesPage.partIntegrations,
};

/** The parts as links beside the content; the part the address names is marked as the page. */
function SettingsNav({ id, part, t }: { id: string; part: Part; t: Copy }) {
  return (
    <nav aria-label={t.workspacesPage.settings} className="flex min-w-0 flex-wrap content-start gap-2 nav:flex-col nav:items-start">
      {PARTS.map(p => (
        <Button
          key={p}
          asChild
          size="sm"
          variant={part === p ? "secondary" : "ghost"}
          className="aria-[current]:font-semibold aria-[current]:underline aria-[current]:underline-offset-4"
        >
          <Link href={settingsHref(id, p)} aria-current={part === p ? "page" : undefined}>
            {PART_WORDS[p](t)}
          </Link>
        </Button>
      ))}
    </nav>
  );
}

/** The workspace's facts — its name, organization, role, and its marks — and for an admin deleting it. */
function General({ w, shared, t, remove }: { w: Workspace; shared: boolean; t: Copy; remove: FormAction }) {
  return (
    <div className="grid min-w-0 gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{w.name}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-1.5">
            <WorkspaceBadges w={w} shared={shared} t={t} />
          </div>
        </CardContent>
      </Card>
      {w.role === "admin" && (
        <Card>
          <DeleteWorkspace workspaceId={w.id} t={t} removeWorkspace={remove} />
        </Card>
      )}
    </div>
  );
}

/** The workspace's people: their handles, their roles in words, direct shares marked; for an admin, an invite. */
function People({ w, members, t, invite }: { w: Workspace; members: WorkspaceMember[]; t: Copy; invite: FormAction }) {
  const p = t.workspacesPage;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{p.members}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-1 text-sm">
          {members.map(m => (
            <MemberLine key={m.personId} m={m} t={t} />
          ))}
        </ul>
        {w.role === "admin" && <InviteToWorkspace workspaceId={w.id} t={t} inviteSomeone={invite} />}
      </CardContent>
    </Card>
  );
}

/** One agent in the workspace: its name and owner; the person's own with the other workspaces it is in and a way out. */
function AgentRow({ a, mine, id, t, leave }: { a: WorkspaceAgent; mine: MyAgent | undefined; id: string; t: Copy; leave: FormAction }) {
  const p = t.workspacesPage;
  const others = mine ? otherWorkspaces(mine, id) : [];
  return (
    <li className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm">
      <span className="min-w-0 tabular-nums text-data break-words">
        <AgentName a={a} />
      </span>
      {mine && (
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          {others.length > 0 && <span className="text-muted-foreground">{fill(p.alsoIn, { names: others.join(", ") })}</span>}
          <ActionForm action={leave} submit={p.takeOut} failed={t.failed} className="flex">
            <input type="hidden" name="agentId" value={a.id} />
            <input type="hidden" name="workspaceId" value={id} />
            <input type="hidden" name="done" value={t.agentsPage.removed} />
          </ActionForm>
        </span>
      )}
    </li>
  );
}

/** The way to put one of the person's agents into the workspace: a pick of those not in it yet, or a way to make one when they have none. */
function AddAgent({ id, myAgents, t, join }: { id: string; myAgents: MyAgent[]; t: Copy; join: FormAction }) {
  const p = t.workspacesPage;
  const addable = addableAgents(myAgents, id);
  if (!addable.length) {
    if (!myAgents.length) {
      return (
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/agents?new=agent">{t.newAgent}</Link>
        </Button>
      );
    }
    return <p className="text-sm text-muted-foreground">{p.allAgentsIn}</p>;
  }
  return (
    <ActionForm action={join} submit={t.agentsPage.add} icon="add" failed={t.failed} className="grid gap-2">
      <input type="hidden" name="workspaceId" value={id} />
      <input type="hidden" name="done" value={t.agentsPage.added} />
      <Label>
        {p.addAgent}
        <NativeSelect name="agentId">
          {addable.map(a => (
            <NativeSelectOption key={a.id} value={a.id}>
              {a.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Label>
    </ActionForm>
  );
}

/** The agents in the workspace, each with its owner; the person's own with a way out, and below them the way to put another in. */
function Agents({ id, read, t, join, leave }: { id: string; read: SettingsRead; t: Copy; join: FormAction; leave: FormAction }) {
  const p = t.workspacesPage;
  const joining = useToasted(join);
  const leaving = useToasted(leave);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{p.agentsHere}</CardTitle>
      </CardHeader>
      <CardContent>
        {read.agents.length ? (
          <ul className="grid gap-1.5">
            {read.agents.map(ag => (
              <AgentRow key={ag.id} a={ag} mine={read.myAgents.find(x => x.id === ag.id)} id={id} t={t} leave={leaving} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{p.noAgents}</p>
        )}
        <AddAgent id={id} myAgents={read.myAgents} t={t} join={joining} />
      </CardContent>
    </Card>
  );
}

/** The Members part: the workspace's people with an admin's invite, and its agents with the forms over them. */
function Members({ id, w, read, t, forms }: { id: string; w: Workspace; read: SettingsRead; t: Copy; forms: SettingsActions }) {
  return (
    <div className="grid min-w-0 gap-4">
      <People w={w} members={read.members} t={t} invite={forms.invite} />
      <Agents id={id} read={read} t={t} join={forms.join} leave={forms.leave} />
    </div>
  );
}

/** The Integrations part: GitHub for this workspace; where the installation has no plugin, that nothing can be connected yet. */
function Integrations({ t }: { t: Copy }) {
  const nothing = (
    <Card>
      <CardContent>
        <p className="text-sm text-muted-foreground">{t.workspacesPage.nothingConnected}</p>
      </CardContent>
    </Card>
  );
  const workspace = workspaceOfPath(usePathname());
  return <WorkspaceGithub key={workspace} copy={t} workspace={workspace} fallback={nothing} />;
}

/** The way out when the workspace isn't there, or the person isn't in it. */
function NotHere({ t }: { t: Copy }) {
  return (
    <div className="grid gap-2">
      <p role="alert" className="text-sm text-muted-foreground">
        {t.workspacesPage.notHere}
      </p>
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href="/workspaces">{t.workspaces}</Link>
      </Button>
    </div>
  );
}

type BodyProps = { part: Part; read: SettingsRead | null; id: string; t: Copy; forms: SettingsActions };

/** The settings body: loading until the read comes, the way out when the workspace isn't there, and otherwise the parts as links
 * beside the content, with the part the address names. */
export function SettingsBody({ part, read, id, t, forms }: BodyProps) {
  if (!read) {
    return <p className="text-sm text-muted-foreground">{t.workspacesPage.loading}</p>;
  }
  const w = read.workspace;
  if (!w) {
    return <NotHere t={t} />;
  }
  return (
    <div className="grid min-w-0 gap-4 nav:grid-cols-[11rem_minmax(0,1fr)]">
      <SettingsNav id={id} part={part} t={t} />
      <div className="grid min-w-0 gap-4">
        {part === "general" && <General w={w} shared={read.shared} t={t} remove={forms.remove} />}
        {part === "members" && <Members id={id} w={w} read={read} t={t} forms={forms} />}
        {part === "integrations" && <Integrations t={t} />}
      </div>
    </div>
  );
}

/** A workspace's Settings page (#120): General, Members and Integrations over the workspace's hook. */
export function WorkspaceSettings({ lang, id }: { lang: Language; id: string }) {
  const t = copyFor(lang);
  const { part, read, forms } = useWorkspaceSettings(t, id);
  const w = read?.workspace;
  return (
    <AppShell lang={lang} place={{ nav: "settings", here: w?.name ?? t.workspacesPage.settings, workspaceId: id }}>
      <Page title={t.workspacesPage.settings} icon={NAV_ICONS.settings} intro={w ? fill(t.workspacesPage.settingsIntro, { name: w.name }) : undefined}>
        <SettingsBody part={part} read={read} id={id} t={t} forms={forms} />
      </Page>
    </AppShell>
  );
}
