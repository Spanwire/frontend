// Picking an issue in a workspace's Settings (Spanwire/web #95): a chosen repository's open issues, and a button that puts one on the
// workspace's board, saying who put it there when it already is. Titles and authors are strangers' words, shown as plain text. What it does
// is useGithubIssues'.
import type { ReactNode } from "react";
import Link from "@/components/Link";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { failureText } from "./github";
import type { OpenIssue, PickedIssue } from "./github-issues";
import type { GithubIssuesState, Listing } from "./useGithubIssues";

type Words = Copy["github"]["issues"];

/** What became of picking an issue: who put it on the board, and the way to the task. */
function OnBoard({ t, picked }: { t: Words; picked: PickedIssue }) {
  const already = picked.by === null ? t.already : fill(t.alreadyBy, { name: picked.by });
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

/** Why reading stopped, with a way to read again. */
function Stopped({ copy, refusal, onRetry }: { copy: Copy; refusal: { status: number; error: string }; onRetry: () => void }) {
  return (
    <>
      <output className="text-data">{failureText(copy, refusal)}</output>
      <Button variant="outline" className="justify-self-start" onClick={onRetry}>
        <Icon icon={ACTION_ICONS.refresh} />
        {copy.github.retry}
      </Button>
    </>
  );
}

type ListProps = { copy: Copy; listing: Listing; state: GithubIssuesState };

/** The repository's open issues, how far they are read, and why reading stopped. */
function List({ copy, listing, state }: ListProps) {
  const t = copy.github.issues;
  const { issues, reading, refusal } = listing;
  return (
    <div className="grid gap-3">
      {issues.length > 0 && (
        <ul className="grid max-h-96 gap-2 overflow-y-auto p-1">
          {issues.map(issue => (
            <Row key={issue.key} t={t} issue={issue} picked={state.picked[issue.key]} busy={state.busy} onPick={() => state.pick(issue.key)} />
          ))}
        </ul>
      )}
      {reading && <output className="text-data">{t.reading}</output>}
      {!reading && !refusal && issues.length === 0 && <output className="text-data">{t.none}</output>}
      {refusal && <Stopped copy={copy} refusal={refusal} onRetry={() => state.show(listing.place)} />}
    </div>
  );
}

type ViewProps = { copy: Copy; places: string[]; state: GithubIssuesState };

/** Nothing until a repository feeds the workspace, or at a hub that can't pick. */
export function GithubIssuesView({ copy, places, state }: ViewProps): ReactNode {
  const t = copy.github.issues;
  if (!state.offered || places.length === 0) {
    return null;
  }
  const { listing } = state;
  return (
    <section className="grid gap-3" aria-labelledby="github-issues">
      <h3 id="github-issues" className="font-medium">
        {t.title}
      </h3>
      <p className="text-sm">{t.visibility}</p>
      <label className="grid gap-1 text-sm">
        {t.repository}
        <NativeSelect value={listing?.place ?? ""} onChange={e => state.show(e.target.value)}>
          <NativeSelectOption value="">{t.chooseRepository}</NativeSelectOption>
          {places.map(p => (
            <NativeSelectOption key={p} value={p}>
              {p}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      {listing && places.includes(listing.place) && <List copy={copy} listing={listing} state={state} />}
    </section>
  );
}
