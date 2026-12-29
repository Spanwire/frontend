// Adding a GitHub issue from the Tasks page (WEB #149): a button that opens a dialog with the open issues of every repository that feeds
// the workspace, and a button on each that puts it on the board. Titles and authors are strangers' words, shown as plain text. What it
// does is useAddFromGithub'.
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import Link from "@/components/Link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { failureText } from "./github";
import type { OpenIssue, PickedIssue } from "./github-issues";
import { narrowIssues, useAddFromGithub, type AddFromGithubState, type AgentChoice } from "./useAddFromGithub";

type Words = Copy["github"]["issues"];

/** What a task already on the board says: that it can move to Claude Code, else who put it there, else nobody's name. */
function alreadyText(t: Words, picked: PickedIssue): string {
  if (picked.moveToClaude) {
    return t.alreadyThere;
  }
  return picked.by === null ? t.already : fill(t.alreadyBy, { name: picked.by });
}

/** What became of putting an issue on the board: who put it there, and the way to the task. */
function OnBoard({ t, picked }: { t: Words; picked: PickedIssue }) {
  const already = alreadyText(t, picked);
  return (
    <output className="text-data">
      {picked.posted ? t.added : already}{" "}
      <Link href={picked.path} className="text-primary underline underline-offset-2">
        {t.openTask}
      </Link>
    </output>
  );
}

type RowProps = { t: Words; issue: OpenIssue; picked: PickedIssue | undefined; busy: boolean; onPick: () => void };

/** One open issue: its title linking to the tracker, and the button or what became of it. */
function Row({ t, issue, picked, busy, onPick }: RowProps) {
  return (
    <li className="grid gap-1.5 rounded-xl border border-border p-3">
      <a href={issue.url} target="_blank" rel="noreferrer" className="text-sm break-words underline underline-offset-2">
        {issue.title}
        <span className="sr-only">{` (${t.opens})`}</span>
      </a>
      <p className="text-label break-all text-muted-foreground">{issue.author === null ? issue.key : `${issue.key} · ${fill(t.by, { name: issue.author })}`}</p>
      {picked ? (
        <OnBoard t={t} picked={picked} />
      ) : (
        <Button variant="outline" className="justify-self-start" disabled={busy} onClick={onPick} aria-label={fill(t.addIssue, { issue: issue.key })}>
          {t.add}
        </Button>
      )}
    </li>
  );
}

/** Why one repository couldn't be read, with a way to read it again; the other repositories stay listed. */
function RepoError({ copy, place, refusal, onRetry }: { copy: Copy; place: string; refusal: { status: number; error: string }; onRetry: () => void }) {
  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium break-all">{place}</p>
      <output className="text-data">{failureText(copy, refusal)}</output>
      <Button variant="outline" className="justify-self-start" onClick={onRetry} aria-label={fill(copy.github.issues.retryRepository, { place })}>
        <Icon icon={ACTION_ICONS.refresh} />
        {copy.github.retry}
      </Button>
    </div>
  );
}

/** The narrowed issues of the shown repositories, how far they are read, and why one repository stopped. */
function List({ copy, state }: { copy: Copy; state: AddFromGithubState }) {
  const t = copy.github.issues;
  const shown = state.repo ? state.listings.filter(listing => listing.place === state.repo) : state.listings;
  const rows = narrowIssues(shown, state.query);
  const reading = shown.some(listing => listing.reading);
  const failures = shown.filter(listing => listing.refusal);
  return (
    <div className="grid gap-3">
      {rows.length > 0 && (
        <ul className="grid max-h-96 gap-2 overflow-y-auto p-1">
          {rows.map(({ place, issue }) => (
            <Row
              key={`${place}:${issue.key}`}
              t={t}
              issue={issue}
              picked={state.picked[issue.key]}
              busy={state.busy}
              onPick={() => state.pick(place, issue.key)}
            />
          ))}
        </ul>
      )}
      {reading && <output className="text-data">{t.reading}</output>}
      {failures.map(listing => (
        <RepoError key={listing.place} copy={copy} place={listing.place} refusal={listing.refusal!} onRetry={() => state.retry(listing.place)} />
      ))}
      {!reading && failures.length === 0 && rows.length === 0 && <output className="text-data">{state.query.trim() ? t.noMatch : t.none}</output>}
    </div>
  );
}

/** The filter and repository choice above the issues. */
function Controls({ t, state }: { t: Words; state: AddFromGithubState }) {
  return (
    <>
      <label className="grid gap-1 text-sm">
        {t.filter}
        <Input value={state.query} placeholder={t.filterPlaceholder} onChange={e => state.setQuery(e.target.value)} />
      </label>
      <label className="grid gap-1 text-sm">
        {t.repository}
        <NativeSelect value={state.repo} onChange={e => state.setRepo(e.target.value)}>
          <NativeSelectOption value="">{t.allRepositories}</NativeSelectOption>
          {state.feeds.map(p => (
            <NativeSelectOption key={p} value={p}>
              {p}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      <label className="grid gap-1 text-sm">
        {t.agent}
        <NativeSelect value={state.agent} onChange={e => state.setAgent(e.target.value as AgentChoice)}>
          <NativeSelectOption value="automatic">{t.agentAutomatic}</NativeSelectOption>
          <NativeSelectOption value="claude-code">{t.agentClaude}</NativeSelectOption>
        </NativeSelect>
      </label>
    </>
  );
}

/** The dialog: the filter and repository choice above the issues of every feeding repository. */
function AddFromGithubDialog({ copy, state }: { copy: Copy; state: AddFromGithubState }) {
  const t = copy.github.issues;
  return (
    <Dialog open={state.open} onOpenChange={next => (next ? state.openDialog() : state.closeDialog())}>
      <DialogContent closeLabel={t.close}>
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.visibility}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Controls t={t} state={state} />
          <List copy={copy} state={state} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The button and its dialog, or nothing where the plugin, connection or feeds don't allow it. */
export function AddFromGithubView({ copy, state }: { copy: Copy; state: AddFromGithubState }) {
  if (!state.visible || state.feeds.length === 0) {
    return null;
  }
  return (
    <>
      <Button variant="outline" className="justify-self-start" onClick={state.openDialog}>
        <Icon icon={ACTION_ICONS.add} />
        {copy.github.issues.title}
      </Button>
      <AddFromGithubDialog copy={copy} state={state} />
    </>
  );
}

/** Adding an issue from GitHub for one workspace, reading for itself. */
export function AddFromGithub({ copy, workspace }: { copy: Copy; workspace: string }) {
  const state = useAddFromGithub(copy, workspace);
  return <AddFromGithubView copy={copy} state={state} />;
}
