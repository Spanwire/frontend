// The Insights page: everything the person may read, each thing once, newest first, grouped by the reader's day. The list is the hook's;
// the view only draws it, with the day and the clock from next-app-kit-ui. A task's text links to its page, its state wears the task
// board's look; what is null is left out.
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
import { Page } from "@/components/shell/AppShell";
import { AppShell } from "@/components/shell/Shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { STATE_LOOK } from "@/app/tasks/TaskCard";
import { useWorkspaces } from "@/app/tasks/tasks";
import { InsightsFilters } from "./InsightsFilters";
import { filterOf, hasInsightsFilter, insightsHref } from "./filter";
import { byDay, peopleOf, useInsights, type Added, type DayGroup, type InsightsCopy, type Shown } from "./insights";

type RowProps = { item: Insight; t: InsightsCopy; states: Copy["tasks"]["states"]; when: (at: string) => string; href?: string };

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

/** The row's text: linked to `href` when given, else a task's text to its path, else plain. */
function rowText(item: Insight, href?: string) {
  if (href) {
    return <Link href={href}>{item.what}</Link>;
  }
  if (item.kind === "task" && item.path) {
    return <Link href={item.path}>{item.what}</Link>;
  }
  return item.what;
}

/** One insight: its time, its kind, what it says, who it is about, its workspace, and a task's state; with `href`, its text links there. */
export function InsightRow({ item, t, states, when, href }: RowProps) {
  const who = whoOf(item, t);
  const workspace = item.workspace?.name ?? null;
  const state = item.state && item.state in STATE_LOOK ? (item.state as keyof typeof STATE_LOOK) : null;
  return (
    <li data-insight={item.id} tabIndex={-1} className="grid min-w-0 gap-1 rounded-xl border border-border bg-card p-3">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <time dateTime={item.time} className="shrink-0 text-muted-foreground tabular-nums">
          {when(item.time)}
        </time>
        <span className="flex shrink-0 items-baseline gap-1.5">
          <Icon icon={INSIGHT_ICONS[item.kind]} />
          {t.kinds[item.kind]}
        </span>
        {state && <Badge variant={STATE_LOOK[state]}>{states[state]}</Badge>}
      </div>
      <div className="min-w-0 text-sm break-words line-clamp-2">{rowText(item, href)}</div>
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

/** One day's group: a heading, and the day's rows as a list, in the order given. */
function DayGroup({
  day,
  label,
  items,
  t,
  states,
  when,
}: {
  day: string;
  label: string;
  items: Insight[];
  t: InsightsCopy;
  states: Copy["tasks"]["states"];
  when: (at: string) => string;
}) {
  const heading = `insights-${day}`;
  return (
    <section aria-labelledby={heading} className="grid min-w-0 gap-2">
      <h2 id={heading} className="text-[0.9375rem] font-semibold">
        {label}
      </h2>
      <ul className="grid min-w-0 gap-2">
        {items.map(item => (
          <InsightRow key={`${item.kind}-${item.id}`} item={item} t={t} states={states} when={when} />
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

/** The Insights list: the states the hub can leave it in, the days, and Show more for the next page, with the filters above it. */
function InsightsBody({ t, states }: { t: InsightsCopy; states: Copy["tasks"]["states"] }) {
  const params = useSearchParams();
  const filter = useMemo(() => filterOf(params), [params]);
  const s = useInsights(filter);
  const workspaces = useWorkspaces();
  const display = useDisplaySettings();
  const timeZone = display?.timeZone ?? "UTC";
  const lang = display?.lang ?? "en";
  const when = useDates("clock");
  const groups = useMemo(() => byDay(s.items, timeZone), [s.items, timeZone]);
  const showMoreRef = useRef<HTMLButtonElement>(null);
  const handled = useRef(0);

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

  if (s.status === "unavailable") {
    return <p className="text-sm text-muted-foreground">{t.unavailable}</p>;
  }

  return (
    <div className="grid min-w-0 gap-5">
      <InsightsFilters filter={filter} t={t} workspaces={workspaces} />
      <InsightsContent s={s} filter={filter} t={t} states={states} timeZone={timeZone} lang={lang} when={when} groups={groups} showMoreRef={showMoreRef} />
      <output aria-live="polite" className="sr-only">
        {heardText(t, s.shown, s.lastAdded)}
      </output>
    </div>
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

/** The list, or why it is not there, under the filters. */
function InsightsContent({
  s,
  filter,
  t,
  states,
  timeZone,
  lang,
  when,
  groups,
  showMoreRef,
}: {
  s: ReturnType<typeof useInsights>;
  filter: ReturnType<typeof filterOf>;
  t: InsightsCopy;
  states: Copy["tasks"]["states"];
  timeZone: string;
  lang: string;
  when: (at: string) => string;
  groups: DayGroup[];
  showMoreRef: RefObject<HTMLButtonElement | null>;
}) {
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
  return <InsightsList s={s} t={t} states={states} timeZone={timeZone} lang={lang} when={when} groups={groups} showMoreRef={showMoreRef} />;
}

/** The day groups and Show more. */
function InsightsList({
  s,
  t,
  states,
  timeZone,
  lang,
  when,
  groups,
  showMoreRef,
}: {
  s: ReturnType<typeof useInsights>;
  t: InsightsCopy;
  states: Copy["tasks"]["states"];
  timeZone: string;
  lang: string;
  when: (at: string) => string;
  groups: DayGroup[];
  showMoreRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div className="grid min-w-0 gap-5" aria-busy={s.refreshing || undefined}>
      {groups.map(group => (
        <DayGroup key={group.day} day={group.day} label={longDay(group.items[0]!.time, lang, timeZone)} items={group.items} t={t} states={states} when={when} />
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
      <Page title={t.insights.title} icon={NAV_ICONS.insights} intro={t.insights.intro} area>
        <InsightsBody t={t.insights} states={t.tasks.states} />
      </Page>
    </AppShell>
  );
}
