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
import { failureText } from "./github";
import { GithubIssuesView } from "./GithubIssues";
import type { GithubPlaces } from "./places";
import { Repositories } from "./Ticks";
import { useGithubIssues, type GithubIssuesState } from "./useGithubIssues";
import { useWorkspaceGithub, type WorkspaceGithubState } from "./useWorkspaceGithub";

type Words = Copy["github"]["workspace"];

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
function Unread({ copy, state, refusal }: { copy: Copy; state: WorkspaceGithubState; refusal: Extract<GithubPlaces, { ok: false }> }) {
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
      <Repositories t={copy.github} legend={t.repositories} places={reachable} chosen={chosen} busy={busy} onChange={setTicked} />
      <Button className="justify-self-start" disabled={busy} onClick={() => state.save(chosen, () => setTicked(null))}>
        {t.save}
      </Button>
      <GithubIssuesView copy={copy} places={feeds.filter(p => reachable.places.includes(p))} state={issues} />
    </div>
  );
}

/** What stands in the card: that it reads, that it couldn't, or the part for what was read. */
function Body({ copy, state, issues }: { copy: Copy; state: WorkspaceGithubState; issues: GithubIssuesState }) {
  const t = copy.github.workspace;
  const { read, known } = state;
  if (!known) {
    return <output className="text-data">{t.loading}</output>;
  }
  if (!read) {
    return (
      <div className="grid gap-3">
        <output className="text-data">{t.unreadable}</output>
        <Button variant="outline" className="justify-self-start" onClick={state.retry}>
          <Icon icon={ACTION_ICONS.refresh} />
          {copy.github.retry}
        </Button>
      </div>
    );
  }
  return read.connected ? <Choose copy={copy} feeds={read.feeds} state={state} issues={issues} /> : <NotConnected t={t} />;
}

type ViewProps = { copy: Copy; state: WorkspaceGithubState; issues: GithubIssuesState; fallback: ReactNode };

/** The part for what was read; the fallback without the plugin. */
export function WorkspaceGithubView({ copy, state, issues, fallback }: ViewProps) {
  const t = copy.github.workspace;
  const { read, known, unreadable } = state;
  // Without the plugin, the page's own placeholder stands.
  if (known && !read && !unreadable) {
    return fallback;
  }
  return (
    <Card data-testid="github-workspace">
      <CardHeader>
        <CardTitle>{t.title}</CardTitle>
        <CardDescription>{t.intro}</CardDescription>
      </CardHeader>
      <Body copy={copy} state={state} issues={issues} />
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
