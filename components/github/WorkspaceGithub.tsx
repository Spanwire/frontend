// "GitHub for this workspace" in a workspace's Settings, Integrations (Spanwire/web #94, #95; Spanwire ADRs 0109 and 0120): which of the
// person's repositories feed the workspace (choose and save), and a chosen repository's open issues to put one on the workspace's board.
// Connecting stays on the Account page. Without the plugin it shows `fallback`. It stands on its own: the page gives it the workspace.
// What it does is useWorkspaceGithub's and useGithubIssues'.
import { useState, type ReactNode } from "react";
import type { Copy } from "@/components/copy";
import { ACTION_ICONS, Icon } from "@/components/icons";
import Link from "@/components/Link";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { failureText } from "./github";
import { GithubIssuesView } from "./GithubIssues";
import { useGithubIssues, type GithubIssuesState } from "./useGithubIssues";
import { useWorkspaceGithub, type WorkspaceGithubState } from "./useWorkspaceGithub";
import type { Reachable } from "./workspace-github";

type Words = Copy["github"]["workspace"];
type Listed = Extract<Reachable, { ok: true }>;

/** Where the person connects: the Account page. */
const ACCOUNT = "/account";

/** Not connected yet: that is said, with the way to the Account page. */
function NotConnected({ t }: { t: Words }) {
  return (
    <>
      <p className="text-sm">{t.notConnected}</p>
      <Link href={ACCOUNT} className="justify-self-start text-sm text-primary underline underline-offset-2">
        {t.toAccount}
      </Link>
    </>
  );
}

/** Why the repositories can't be read, to try again or to sign in at GitHub again on the Account page. */
function Unread({ copy, state, refusal }: { copy: Copy; state: WorkspaceGithubState; refusal: Extract<Reachable, { ok: false }> }) {
  const t = copy.github.workspace;
  return (
    <div className="grid gap-3">
      <output className="text-data">{failureText(copy, refusal)}</output>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" disabled={state.busy} onClick={state.retry}>
          <Icon icon={ACTION_ICONS.refresh} />
          {copy.github.retry}
        </Button>
        <Link href={ACCOUNT} className="text-sm text-primary underline underline-offset-2">
          {t.toAccount}
        </Link>
      </div>
    </div>
  );
}

type TicksProps = { t: Words; places: Listed; chosen: string[]; busy: boolean; onChange: (chosen: string[]) => void };

/** The repositories to tick, and where to give the App more. */
function Repositories({ t, places, chosen, busy, onChange }: TicksProps) {
  if (places.places.length === 0) {
    return <p className="text-data">{t.noRepositories}</p>;
  }
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 font-medium">{t.repositories}</legend>
      <div className="grid max-h-64 gap-2 overflow-y-auto p-1">
        {places.places.map(name => (
          <label key={name} className="flex items-center gap-2 text-sm break-all">
            <Checkbox
              checked={chosen.includes(name)}
              disabled={busy}
              onCheckedChange={on => onChange(on === true ? [...chosen, name] : chosen.filter(x => x !== name))}
            />
            {name}
          </label>
        ))}
      </div>
      {places.installUrl && (
        <a className="justify-self-start text-sm underline" href={places.installUrl} target="_blank" rel="noreferrer">
          {t.more}
        </a>
      )}
    </fieldset>
  );
}

type ChooseProps = { copy: Copy; feeds: string[]; state: WorkspaceGithubState; issues: GithubIssuesState };

/** Connected: the repositories to tick for this workspace, saved together. One no longer reached drops out on saving. */
function Choose({ copy, feeds, state, issues }: ChooseProps) {
  const t = copy.github.workspace;
  const [ticked, setTicked] = useState<string[] | null>(null);
  const { reachable, busy } = state;
  if (reachable === null) {
    return <output className="text-data">{copy.github.reading}</output>;
  }
  if (!reachable.ok) {
    return <Unread copy={copy} state={state} refusal={reachable} />;
  }
  const chosen = (ticked ?? feeds).filter(p => reachable.places.includes(p));
  return (
    <div className="grid gap-4">
      <p className="text-sm">{t.visibility}</p>
      <Repositories t={t} places={reachable} chosen={chosen} busy={busy} onChange={setTicked} />
      <Button className="justify-self-start" disabled={busy} onClick={() => state.save(chosen)}>
        {t.save}
      </Button>
      <GithubIssuesView copy={copy} places={feeds.filter(p => reachable.places.includes(p))} state={issues} />
    </div>
  );
}

type ViewProps = { copy: Copy; state: WorkspaceGithubState; issues: GithubIssuesState; fallback: ReactNode };

/** The part for what was read; the fallback until known and without the plugin. */
export function WorkspaceGithubView({ copy, state, issues, fallback }: ViewProps) {
  const t = copy.github.workspace;
  const { read, known } = state;
  // Until the first read is over, and without the plugin, the page's own placeholder stands.
  if (!known || !read) {
    return fallback;
  }
  return (
    <Card data-testid="github-workspace">
      <CardHeader>
        <CardTitle>{t.title}</CardTitle>
        <CardDescription>{t.intro}</CardDescription>
      </CardHeader>
      {read.connected ? <Choose copy={copy} feeds={read.feeds} state={state} issues={issues} /> : <NotConnected t={t} />}
    </Card>
  );
}

type Props = { copy: Copy; workspace: string; fallback: ReactNode };

/** GitHub for this workspace, reading for itself. */
export function WorkspaceGithub({ copy, workspace, fallback }: Props) {
  const state = useWorkspaceGithub(copy, workspace);
  const issues = useGithubIssues(copy, workspace);
  return <WorkspaceGithubView copy={copy} state={state} issues={issues} fallback={fallback} />;
}
