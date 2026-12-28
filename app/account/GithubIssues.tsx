// Picking an issue on the GitHub card (Spanwire/web #95): a chosen repository's open issues, and a button that puts one on a workspace's
// board, saying who put it there when it already is. Titles and authors are strangers' words, shown as plain text. What it does is
// useGithubIssues'.
import { useState, type ReactNode } from "react";
import type { Language } from "@/client/language";
import Link from "@/components/Link";
import { copyFor, type Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { failureText, type GithubRead } from "./github";
import type { OpenIssue, PickedIssue } from "./github-issues";
import { pickedKey, useGithubIssues, type GithubIssuesState, type Listing } from "./useGithubIssues";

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

type ListProps = { copy: Copy; listing: Listing; workspace: string; state: GithubIssuesState };

/** The repository's open issues, how far they are read, and why reading stopped. */
function List({ copy, listing, workspace, state }: ListProps) {
  const t = copy.github.issues;
  const { issues, reading, refusal } = listing;
  return (
    <div className="grid gap-3">
      {issues.length > 0 && (
        <ul className="grid max-h-96 gap-2 overflow-y-auto p-1">
          {issues.map(issue => (
            <Row
              key={issue.key}
              t={t}
              issue={issue}
              picked={state.picked[pickedKey(workspace, issue.key)]}
              busy={state.busy}
              onPick={() => state.pick(workspace, issue.key)}
            />
          ))}
        </ul>
      )}
      {reading && <output className="text-data">{t.reading}</output>}
      {!reading && !refusal && issues.length === 0 && <output className="text-data">{t.none}</output>}
      {refusal && <Stopped copy={copy} refusal={refusal} onRetry={() => state.show(listing.place)} />}
    </div>
  );
}

type SelectProps = { label: string; value: string; onChange: (value: string) => void; children: ReactNode };

/** A choice with its name. */
function Select({ label, value, onChange, children }: SelectProps) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      <NativeSelect value={value} onChange={e => onChange(e.target.value)}>
        {children}
      </NativeSelect>
    </label>
  );
}

type RepositoryProps = { t: Words; places: string[]; value: string; onChange: (place: string) => void };

/** The saved repositories to choose one of. */
function Repository({ t, places, value, onChange }: RepositoryProps) {
  return (
    <Select label={t.repository} value={value} onChange={onChange}>
      <NativeSelectOption value="">{t.chooseRepository}</NativeSelectOption>
      {places.map(p => (
        <NativeSelectOption key={p} value={p}>
          {p}
        </NativeSelectOption>
      ))}
    </Select>
  );
}

type ViewProps = { copy: Copy; read: GithubRead; state: GithubIssuesState };

/** Nothing until a repository and a workspace are saved, or at a hub that can't pick. */
export function GithubIssuesView({ copy, read, state }: ViewProps) {
  const t = copy.github.issues;
  const [workspace, setWorkspace] = useState("");
  const workspaces = (read.choices ?? []).filter(c => read.workspaces.includes(c.id));
  const chosen = workspaces.find(w => w.id === workspace) ?? workspaces[0];
  if (!state.offered || !chosen || read.places.length === 0) {
    return null;
  }
  const { listing } = state;
  return (
    <section className="grid gap-3" aria-labelledby="github-issues">
      <h3 id="github-issues" className="font-medium">
        {t.title}
      </h3>
      <p className="text-sm">{t.visibility}</p>
      <Repository t={t} places={read.places} value={listing?.place ?? ""} onChange={state.show} />
      <Select label={t.workspace} value={chosen.id} onChange={setWorkspace}>
        {workspaces.map(w => (
          <NativeSelectOption key={w.id} value={w.id}>
            {w.name}
          </NativeSelectOption>
        ))}
      </Select>
      {listing && read.places.includes(listing.place) && <List copy={copy} listing={listing} workspace={chosen.id} state={state} />}
    </section>
  );
}

/** The part of the card, reading for itself. */
export function GithubIssues({ lang, read }: { lang: Language; read: GithubRead }) {
  const copy = copyFor(lang);
  const state = useGithubIssues(copy);
  return <GithubIssuesView copy={copy} read={read} state={state} />;
}
