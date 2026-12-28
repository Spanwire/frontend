// The Insights page (#102): everything the person may read, each thing once, newest first, grouped by the reader's day, with the chosen
// row read in full beside the list (Workbench). A row's text links to it (?id=), the filters stay in the address, and what is null is left out.
import { useDates, useDisplaySettings } from "next-app-kit-ui";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useSearchParams } from "@/client/navigation";
import type { Language } from "@/client/language";
import type { Insight } from "@/client/types";
import Link from "@/components/Link";
import { copyFor, type Copy } from "@/components/copy";
import { longDay } from "@/components/dates";
import { fill } from "@/components/fill";
import { Icon, INSIGHT_ICONS, NAV_ICONS } from "@/components/icons";
import { Page, Workbench } from "@/components/shell/AppShell";
import { openRowLink } from "@/components/shell/LinkedRow";
import { AppShell } from "@/components/shell/Shell";
import { NothingSelected } from "@/components/shell/TableBits";
import { Button } from "@/components/ui/button";
import { useWorkspaces } from "@/components/shell/person-workspaces";
import { InsightInspector } from "./InsightInspector";
import { InsightsFilters } from "./InsightsFilters";
import { StateBadge } from "./StateBadge";
import { filterOf, hasInsightsFilter, insightsHref, type InsightsFilter } from "./filter";
import { byDay, peopleOf, useInsights, type Added, type DayGroup, type InsightsCopy, type Shown } from "./insights";

/** What every row of the list needs: the copy and the clock. */
type RowBits = { t: InsightsCopy; states: Copy["tasks"]["states"]; when: (at: string) => string };

/** What the list needs beyond the rows' bits: the filter for their links, and the chosen row's id. */
type ListBits = RowBits & { filter: InsightsFilter; chosenId: string | null };

/** One row's own bits: the item, its link, and whether it is the chosen one. */
type RowProps = { item: Insight; href: string; current?: boolean } & RowBits;

/** Who a row is about, in words: a message's sender and its recipients, else its agent; nothing when there is nobody to name. */
function whoOf(item: Insight, t: InsightsCopy): string | null {
  const people = peopleOf(item);
  if (item.kind !== "message") {
    return people.from;
  }
  if (people.from && people.to.length) {
    return fill(t.to, { from: people.from, to: people.to.join(", ") });
  }
  return people.from ?? (people.to.length ? people.to.join(", ") : null);
}

/** One insight: its time, its kind, its text as the link that chooses it, who it is about, its workspace, and a task's state. */
export function InsightRow({ item, t, states, when, href, current = false }: RowProps) {
  const who = whoOf(item, t);
  const workspace = item.workspace?.name ?? null;
  return (
    <li
      data-insight={item.id}
      tabIndex={-1}
      onClick={openRowLink}
      className={`grid min-w-0 cursor-pointer gap-1 rounded-xl border bg-card p-3 ${current ? "border-foreground ring-1 ring-foreground" : "border-border"}`}
    >
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <time dateTime={item.time} className="shrink-0 text-muted-foreground tabular-nums">
          {when(item.time)}
        </time>
        <span className="flex shrink-0 items-baseline gap-1.5">
          <Icon icon={INSIGHT_ICONS[item.kind]} />
          {t.kinds[item.kind]}
        </span>
        <StateBadge state={item.state} states={states} />
      </div>
      <div className="min-w-0 text-sm break-words line-clamp-2">
        <Link href={href} aria-current={current ? "true" : undefined} data-row-link className="underline-offset-4 hover:underline">
          {item.what}
        </Link>
      </div>
      {(who || workspace) && (
        <p className="flex min-w-0 flex-wrap gap-x-1.5 text-label text-muted-foreground">
          {who && <span className="min-w-0 break-words">{who}</span>}
          {who && workspace && <span aria-hidden="true">·</span>}
          {workspace && <span className="min-w-0 break-words">{workspace}</span>}
        </p>
      )}
    </li>
  );
}

/** One day's group: a heading, and the day's rows as a list, in the order given; each row's text links to the insight. */
function DayGroup({ day, label, items, ...bits }: { day: string; label: string; items: Insight[] } & ListBits) {
  const heading = `insights-${day}`;
  return (
    <section aria-labelledby={heading} className="grid min-w-0 gap-2">
      <h2 id={heading} className="text-[0.9375rem] font-semibold">
        {label}
      </h2>
      <ul className="grid min-w-0 gap-2">
        {items.map(item => (
          <InsightRow key={`${item.kind}-${item.id}`} item={item} {...bits} href={insightsHref(bits.filter, item.id)} current={item.id === bits.chosenId} />
        ))}
      </ul>
    </section>
  );
}

/** What the newest of the two announcements says: the count after a filter change, none included, or how many Show more added. */
export function heardText(t: InsightsCopy, shown: Shown | null, added: Added | null): string {
  if (shown && (!added || shown.at > added.at)) {
    return fill(shown.more ? t.shownMore : t.shown, { n: shown.count });
  }
  return added ? fill(t.added, { n: added.count }) : "";
}

/** The Insights page: the filters, the list, the live region, and the chosen row in full in the inspector (Workbench). */
function InsightsBody({ t }: { t: Copy }) {
  const params = useSearchParams();
  // The filter keeps its object while only the chosen row's id changes in the address, so choosing or closing a row asks the hub nothing again.
  const filterKey = insightsHref(filterOf(params));
  const filter = useMemo(() => filterOf(params), [filterKey]);
  const id = params.get("id");
  const s = useInsights(filter);
  const workspaces = useWorkspaces();
  const display = useDisplaySettings();
  const timeZone = display?.timeZone ?? "UTC";
  const lang = display?.lang ?? "en";
  const when = useDates("clock");
  const groups = useMemo(() => byDay(s.items, timeZone), [s.items, timeZone]);
  const showMoreRef = useRef<HTMLButtonElement>(null);
  const handled = useRef(0);
  const lastChosen = useRef<{ id: string; filter: InsightsFilter } | null>(null);
  const chosen = id ? (s.items.find(item => item.id === id) ?? null) : null;
  const bits: ListBits = { t: t.insights, states: t.tasks.states, when, filter, chosenId: chosen?.id ?? null };

  /** After Show more, keeps the focus on the button, or moves it to the first new row when there is no next page. */
  useEffect(() => {
    if (!s.lastAdded || handled.current === s.lastAdded.at) {
      return;
    }
    handled.current = s.lastAdded.at;
    if (showMoreRef.current) {
      showMoreRef.current.focus();
    } else {
      document.querySelector<HTMLElement>(`[data-insight="${CSS.escape(s.lastAdded.firstId)}"]`)?.focus();
    }
  }, [s.lastAdded]);

  /** After the drawer closes, the focus goes back to the chosen row's link; a changed filter drops the choice too, but keeps the focus. */
  useEffect(() => {
    const before = lastChosen.current;
    lastChosen.current = chosen && { id: chosen.id, filter };
    if (before && !chosen && before.filter === filter) {
      document.querySelector<HTMLElement>(`[data-insight="${CSS.escape(before.id)}"] [data-row-link]`)?.focus();
    }
  }, [chosen, filter]);

  if (s.status === "unavailable") {
    return (
      <Page title={t.insights.title} icon={NAV_ICONS.insights} intro={t.insights.intro} area>
        <p className="text-sm text-muted-foreground">{t.insights.unavailable}</p>
      </Page>
    );
  }

  return (
    <Workbench
      icon={NAV_ICONS.insights}
      title={t.insights.title}
      area
      intro={t.insights.intro}
      inspector={chosen ? <InsightInspector item={chosen} t={t} /> : <NothingSelected text={t.shell.inspectorEmpty} />}
      inspectorTitle={t.grid.details}
      selected={chosen !== null}
      closeHref={insightsHref(filter)}
      closeLabel={t.grid.close}
    >
      <div className="grid min-w-0 gap-5">
        <InsightsFilters filter={filter} t={t.insights} workspaces={workspaces} />
        <InsightsContent s={s} bits={bits} timeZone={timeZone} lang={lang} groups={groups} showMoreRef={showMoreRef} />
        <output aria-live="polite" className="sr-only">
          {heardText(t.insights, s.shown, s.lastAdded)}
        </output>
      </div>
    </Workbench>
  );
}

/** That the hub can't be reached, with the button to ask again. */
export function InsightsUnreachable({ t, retry }: { t: InsightsCopy; retry: () => void }) {
  return (
    <div className="grid gap-2">
      <p role="alert" className="text-sm text-muted-foreground">
        {t.unreachable}
      </p>
      <Button onClick={retry} className="w-fit">
        {t.retry}
      </Button>
    </div>
  );
}

type ContentProps = {
  s: ReturnType<typeof useInsights>;
  bits: ListBits;
  timeZone: string;
  lang: string;
  groups: DayGroup[];
  showMoreRef: RefObject<HTMLButtonElement | null>;
};

/** The list, or why it is not there, under the filters. */
function InsightsContent({ s, bits, timeZone, lang, groups, showMoreRef }: ContentProps) {
  const { filter, t } = bits;
  if (s.status === "loading") {
    return <output className="text-sm text-muted-foreground">{t.loading}</output>;
  }
  if (s.status === "unreachable") {
    return <InsightsUnreachable t={t} retry={s.retry} />;
  }
  if (s.status === "noWorkspace") {
    return (
      <div className="grid gap-2">
        <p role="alert" className="text-sm text-muted-foreground">
          {t.noWorkspace}
        </p>
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href={insightsHref({ ...filter, workspace: undefined })}>{t.showAllWorkspaces}</Link>
        </Button>
      </div>
    );
  }
  if (!s.items.length) {
    return hasInsightsFilter(filter) ? (
      <div className="grid gap-2">
        <p className="text-sm text-muted-foreground">{t.noMatch}</p>
        <Button asChild variant="ghost" size="sm" className="w-fit">
          <Link href="/insights">{t.clearAllFilters}</Link>
        </Button>
      </div>
    ) : (
      <p className="text-sm text-muted-foreground">{t.empty}</p>
    );
  }
  return <InsightsList s={s} {...bits} timeZone={timeZone} lang={lang} groups={groups} showMoreRef={showMoreRef} />;
}

type ListProps = {
  s: ReturnType<typeof useInsights>;
  timeZone: string;
  lang: string;
  groups: DayGroup[];
  showMoreRef: RefObject<HTMLButtonElement | null>;
} & ListBits;

/** The day groups and Show more. */
function InsightsList({ s, timeZone, lang, groups, showMoreRef, ...bits }: ListProps) {
  const t = bits.t;
  return (
    <div className="grid min-w-0 gap-5" aria-busy={s.refreshing || undefined}>
      {groups.map(group => (
        <DayGroup key={group.day} day={group.day} label={longDay(group.items[0]!.time, lang, timeZone)} items={group.items} {...bits} />
      ))}
      {s.moreFailed && (
        <p role="alert" className="text-sm text-muted-foreground">
          {t.moreFailed}
        </p>
      )}
      {s.next && (
        <Button ref={showMoreRef} onClick={() => void s.loadMore()} disabled={s.loadingMore || s.refreshing} className="w-fit">
          {t.showMore}
        </Button>
      )}
    </div>
  );
}

/** The Insights page under the shell. */
export function InsightsView({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  return (
    <AppShell lang={lang} place={{ nav: "insights", here: t.insights.title }}>
      <InsightsBody t={t} />
    </AppShell>
  );
}
