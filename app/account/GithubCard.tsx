// The Account page's GitHub card (Spanwire/web #94; Spanwire ADRs 0109 and 0120): an operator sees whether the App is set up and starts
// making it; a person connects, chooses the workspaces and repositories of the connection, and disconnects. Which repositories feed a
// workspace is in the workspace's Settings (components/github, #94); its issues are added on the Tasks page (WEB #149). Without the plugin
// it shows nothing.
// What it does is useGithub's.
import { useState } from "react";
import type { Language } from "@/client/language";
import { copyFor, type Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import Link from "@/components/Link";
import { RepositoryLabels } from "@/components/github/RepositoryLabels";
import { Repositories, Ticks } from "@/components/github/Ticks";
import { Confirm, Dialog } from "../sessions/SessionDialogs";
import { settingsHref } from "../workspaces/workspace-settings";
import { failureText, type GithubRead, type GithubSetup } from "./github";
import { useGithub, type Github } from "./useGithub";

type Words = Copy["github"];

/** Whether the App is set up, in words. */
export function setupText(t: Words, { state, setUp }: GithubSetup): string {
  if (state !== "ready") {
    return t.state[state];
  }
  if (setUp === null) {
    return t.setUpUnknown;
  }
  return setUp ? t.isSetUp : t.notSetUp;
}

/** The operator's part: how the App stands, and while it isn't set up, the button that starts making it. */
function Operator({ t, setup, github }: { t: Words; setup: GithubSetup; github: Github }) {
  const { busy, inApp, setUp: onSetUp } = github;
  const [organization, setOrganization] = useState("");
  return (
    <div className="grid gap-2">
      <p className="font-medium">{t.appTitle}</p>
      <output className="text-data">{setupText(t, setup)}</output>
      {setup.state === "ready" && setup.setUp === false && inApp && <p className="text-data">{t.inBrowser}</p>}
      {setup.state === "ready" && setup.setUp === false && !inApp && (
        <form
          className="grid gap-2"
          onSubmit={e => {
            e.preventDefault();
            onSetUp(organization);
          }}
        >
          <label className="grid gap-1 text-sm">
            {t.organization}
            <Input value={organization} maxLength={100} onChange={e => setOrganization(e.target.value)} />
          </label>
          <p className="text-data text-muted-foreground">{t.organizationHint}</p>
          <Button type="submit" className="justify-self-start" disabled={busy}>
            <Icon icon={ACTION_ICONS.external} />
            {t.setUp}
          </Button>
        </form>
      )}
    </div>
  );
}

/** The workspaces couldn't be read: that is said, with a way to try again. */
function NoChoices({ t, github }: { t: Words; github: Github }) {
  return (
    <div className="grid gap-2">
      <output className="text-data">{t.workspacesFailed}</output>
      <Button variant="outline" className="justify-self-start" disabled={github.busy} onClick={github.retry}>
        <Icon icon={ACTION_ICONS.refresh} />
        {t.retry}
      </Button>
    </div>
  );
}

type WorkspacesProps = { t: Words; read: GithubRead; chosen: string[]; github: Github; onChange: (w: string[]) => void };

/** The workspaces to tick, with who then reads an issue's title and text. */
function Workspaces({ t, read, chosen, github, onChange }: WorkspacesProps) {
  if (read.choices === null) {
    return <NoChoices t={t} github={github} />;
  }
  return (
    <div className="grid gap-2">
      <p className="text-sm">{t.visibility}</p>
      {read.choices.length === 0 ? (
        <p className="text-data">{t.noWorkspaces}</p>
      ) : (
        <Ticks legend={t.workspaces} options={read.choices} chosen={chosen} busy={github.busy} onChange={onChange} />
      )}
    </div>
  );
}

/** Not connected yet: the workspaces, then on to GitHub. */
function Connect({ t, read, github }: { t: Words; read: GithubRead; github: Github }) {
  const [chosen, setChosen] = useState<string[]>([]);
  if (github.inApp) {
    return <p className="text-data">{t.inBrowser}</p>;
  }
  return (
    <div className="grid gap-3">
      <Workspaces t={t} read={read} chosen={chosen} github={github} onChange={setChosen} />
      <Button className="justify-self-start" disabled={github.busy || chosen.length === 0} onClick={() => github.connect(chosen)}>
        <Icon icon={ACTION_ICONS.external} />
        {t.connect}
      </Button>
    </div>
  );
}

type ChooseProps = { t: Words; copy: Copy; read: GithubRead; github: Github };

/** Why the repositories can't be read, to try again or to sign in at GitHub again. */
function Unread({ t, copy, read, github, refusal }: ChooseProps & { refusal: { status: number; error: string } }) {
  return (
    <div className="grid gap-3">
      <output className="text-data">{failureText(copy, refusal)}</output>
      {github.inApp && <p className="text-data">{t.inBrowser}</p>}
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" disabled={github.busy} onClick={github.retry}>
          <Icon icon={ACTION_ICONS.refresh} />
          {t.retry}
        </Button>
        {!github.inApp && (
          <Button variant="outline" disabled={github.busy || read.workspaces.length === 0} onClick={() => github.connect(read.workspaces)}>
            <Icon icon={ACTION_ICONS.external} />
            {t.reconnect}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Connected: the workspaces and repositories, saved together. A repository no longer reached drops out on saving. */
function Choose(props: ChooseProps) {
  const { t, read, github } = props;
  const [workspaces, setWorkspaces] = useState<string[] | null>(null);
  const [repositories, setRepositories] = useState<string[] | null>(null);
  const { places, busy } = github;
  const inWorkspaces = workspaces ?? read.workspaces;
  if (places === null) {
    return <output className="text-data">{t.reading}</output>;
  }
  if (!places.ok) {
    return <Unread {...props} refusal={places} />;
  }
  const picked = (repositories ?? read.places).filter(p => places.places.includes(p));
  return (
    <div className="grid gap-3">
      <Workspaces t={t} read={read} chosen={inWorkspaces} github={github} onChange={setWorkspaces} />
      <Repositories t={t} legend={t.repositories} places={places} chosen={picked} busy={busy} onChange={setRepositories} />
      <Button className="justify-self-start" disabled={busy || inWorkspaces.length === 0} onClick={() => github.save(picked, inWorkspaces)}>
        {t.save}
      </Button>
    </div>
  );
}

/** Where the repositories per workspace are: each covered workspace's Settings, under Integrations. */
function PerWorkspace({ t, read }: { t: Words; read: GithubRead }) {
  const covered = (read.choices ?? []).filter(c => read.workspaces.includes(c.id));
  if (covered.length === 0) {
    return null;
  }
  return (
    <div className="grid gap-1">
      <p className="text-sm">{t.perWorkspace}</p>
      <ul className="grid gap-1">
        {covered.map(({ id, name }) => (
          <li key={id} className="text-sm">
            <Link href={settingsHref(id, "integrations")} className="underline underline-offset-2">
              {fill(t.perWorkspaceLink, { name })}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The disconnect button and its question. */
function Disconnect({ t, busy, onDisconnect }: { t: Words; busy: boolean; onDisconnect: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button variant="ghost" className="justify-self-start" disabled={busy} onClick={() => setAsking(true)}>
        {t.disconnect}
      </Button>
      <Dialog open={asking} onClose={() => setAsking(false)} labelledBy="github-disconnect">
        <DialogTitle id="github-disconnect">{t.disconnectTitle}</DialogTitle>
        <p className="text-sm">{t.disconnectText}</p>
        <Confirm
          keep={t.keep}
          onKeep={() => setAsking(false)}
          confirm={t.disconnect}
          onConfirm={() => {
            setAsking(false);
            onDisconnect();
          }}
        />
      </Dialog>
    </>
  );
}

/** The card for what was read. A person can't connect to an App an operator sees isn't made yet. */
export function GithubView({ copy, github }: { copy: Copy; github: Github }) {
  const t = copy.github;
  const { read, busy } = github;
  if (!read) {
    return null;
  }
  return (
    <Card data-testid="github-card">
      <CardTitle>{t.title}</CardTitle>
      <CardDescription>{t.intro}</CardDescription>
      {read.setup && <Operator t={t} setup={read.setup} github={github} />}
      {read.connected ? (
        <>
          <output className="text-data">{fill(t.connected, { n: read.places.length })}</output>
          <Choose t={t} copy={copy} read={read} github={github} />
          <PerWorkspace t={t} read={read} />
          <RepositoryLabels copy={copy} places={read.places} />
          <Disconnect t={t} busy={busy} onDisconnect={github.disconnect} />
        </>
      ) : (
        read.setup?.setUp !== false && <Connect t={t} read={read} github={github} />
      )}
    </Card>
  );
}

/** The card, reading for itself. */
export function GithubCard({ lang }: { lang: Language }) {
  const copy = copyFor(lang);
  const github = useGithub(copy);
  return <GithubView copy={copy} github={github} />;
}
