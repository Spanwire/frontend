// What the side bar's search found (ADR 0059), in place of the side bar's lists while there are words in it: the sessions, the messages,
// the tasks and the journal entries, a few of each, and the way to every match in Insights.
import Link from "@/components/Link";
import type { Found } from "./search";
import { insightsHref } from "@/app/insights/filter";
import { fill } from "@/components/fill";
import { Icon, NAV_ICONS } from "@/components/icons";
import { cn } from "@/lib/utils";
import { SIDE_LIST, SIDE_ROW, SIDE_SECTION } from "./side";

/** The results' words. */
export type ResultWords = {
  sessions: string;
  messages: string;
  tasks: string;
  entries: string;
  all: string;
  nothing: string;
  searching: string;
  results: string;
};

/** One found thing: a link with its name and, under it, where it is or what it says. */
function Hit({ href, name, under, onOpen }: { href: string; name: string; under: string; onOpen: () => void }) {
  return (
    <li>
      <Link href={href} onClick={onOpen} className={cn(SIDE_ROW, "flex-col items-start gap-0 py-1.5")}>
        <span className="w-full truncate">{name}</span>
        <span className="w-full truncate text-[12px] text-muted-foreground">{under}</span>
      </Link>
    </li>
  );
}

/** What the search says while it looks and when it found nothing. */
function statusOf(busy: boolean, none: boolean, words: ResultWords): string {
  if (busy) {
    return words.searching;
  }
  return none ? words.nothing : "";
}

type Props = {
  query: string;
  found: Found | null;
  busy: boolean;
  states: Record<string, string>;
  taskStates: Record<string, string>;
  words: ResultWords;
  onOpen: () => void;
};

/** The sessions, messages, tasks and journal entries found for `query`, or that the search is on its way or found nothing. */
export function SearchResults({ query, found, busy, states, taskStates, words, onOpen }: Props) {
  const none = !!found && !found.sessions.length && !found.messages.length && !found.tasks.length && !found.entries.length;
  const status = statusOf(busy, none, words);
  return (
    <section aria-label={words.results} className="min-h-0 flex-1 overflow-y-auto pb-3">
      <output className={cn("block", SIDE_SECTION, !status && "sr-only")}>{status}</output>
      {found && found.sessions.length > 0 && (
        <>
          <h2 className={SIDE_SECTION}>{words.sessions}</h2>
          <ul className={SIDE_LIST}>
            {found.sessions.map(x => (
              <Hit key={x.href} href={x.href} name={x.name} under={`${x.station} · ${states[x.state] ?? x.state}`} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
      {found && found.messages.length > 0 && (
        <>
          <h2 className={SIDE_SECTION}>{words.messages}</h2>
          <ul className={SIDE_LIST}>
            {found.messages.map(m => (
              <Hit key={m.id} href={m.href} name={m.with} under={m.text} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
      {found && found.tasks.length > 0 && (
        <>
          <h2 className={SIDE_SECTION}>{words.tasks}</h2>
          <ul className={SIDE_LIST}>
            {found.tasks.map(x => (
              <Hit key={x.href} href={x.href} name={x.name} under={taskStates[x.state] ?? x.state} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
      {found && found.entries.length > 0 && (
        <>
          <h2 className={SIDE_SECTION}>{words.entries}</h2>
          <ul className={SIDE_LIST}>
            {found.entries.map(x => (
              <Hit key={x.href} href={x.href} name={x.name} under={x.under} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
      <div className="px-2 pt-2">
        <Link href={insightsHref({ q: query.trim() })} onClick={onOpen} className={cn(SIDE_ROW, "text-muted-foreground")}>
          <Icon icon={NAV_ICONS.insights} className="self-center! transform-none!" />
          <span className="truncate">{fill(words.all, { q: query.trim() })}</span>
        </Link>
      </div>
    </section>
  );
}
