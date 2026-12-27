// The Insights page: everything the person may read, each thing once, newest first, grouped by the reader's day. The list is the hook's;
// the view only draws it, with the day and the clock from next-app-kit-ui. A task's text links to its page, its state wears the task
// board's look; what is null is left out.
import { useDates, useDisplaySettings } from "next-app-kit-ui";
import { useEffect, useMemo, useRef } from "react";
import type { Language } from "@/client/language";
import type { Insight } from "@/client/types";
import Link from "@/components/Link";
import { copyFor, type Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { Icon, INSIGHT_ICONS, NAV_ICONS } from "@/components/icons";
import { Page } from "@/components/shell/AppShell";
import { AppShell } from "@/components/shell/Shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { STATE_LOOK } from "@/app/tasks/TaskCard";
import { byDay, peopleOf, useInsights, type InsightsCopy } from "./insights";

type RowProps = { item: Insight; t: InsightsCopy; states: Copy["tasks"]["states"]; when: (at: string) => string };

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

/** One insight: its time, its kind, what it says, who it is about, its workspace, and a task's state. */
export function InsightRow({ item, t, states, when }: RowProps) {
  const who = whoOf(item, t);
  const workspace = item.workspace?.name ?? null;
  const stateWord = item.kind === "task" && item.state && item.state in states ? states[item.state as keyof typeof states] : null;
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
        {stateWord && (
          <Badge variant={(STATE_LOOK as Record<string, (typeof STATE_LOOK)[keyof typeof STATE_LOOK]>)[item.state!] ?? "neutral"}>{stateWord}</Badge>
        )}
      </div>
      <div className="min-w-0 text-sm break-words line-clamp-2">
        {item.kind === "task" && item.path ? <Link href={item.path}>{item.what}</Link> : item.what}
      </div>
      {(who || workspace) && (
        <p className="flex min-w-0 flex-wrap gap-x-1.5 text-label text-muted-foreground">
          {who && <span className="min-w-0 break-words">{who}</span>}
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

/** The Insights list: the states the hub can leave it in, the days, and Show more for the next page. */
function InsightsBody({ t, states }: { t: InsightsCopy; states: Copy["tasks"]["states"] }) {
  const s = useInsights();
  const display = useDisplaySettings();
  const timeZone = display?.timeZone ?? "UTC";
  const lang = display?.lang ?? "en";
  const when = useDates("clock");
  const groups = useMemo(() => byDay(s.items, timeZone), [s.items, timeZone]);
  const dayLabel = useMemo(
    () => (at: string) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric", timeZone }).format(new Date(at)),
    [lang, timeZone],
  );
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

  if (s.status === "loading") {
    return <output className="text-sm text-muted-foreground">{t.loading}</output>;
  }
  if (s.status === "unavailable") {
    return <p className="text-sm text-muted-foreground">{t.unavailable}</p>;
  }
  if (s.status === "unreachable") {
    return (
      <div className="grid gap-2">
        <p role="alert" className="text-sm text-muted-foreground">
          {t.unreachable}
        </p>
        <Button onClick={() => void s.retry()} className="w-fit">
          {t.retry}
        </Button>
      </div>
    );
  }
  if (!s.items.length) {
    return <p className="text-sm text-muted-foreground">{t.empty}</p>;
  }
  return (
    <div className="grid min-w-0 gap-5">
      {groups.map(group => (
        <DayGroup key={group.day} day={group.day} label={dayLabel(group.items[0]!.time)} items={group.items} t={t} states={states} when={when} />
      ))}
      {s.moreFailed && (
        <p role="alert" className="text-sm text-muted-foreground">
          {t.moreFailed}
        </p>
      )}
      {s.next && (
        <Button ref={showMoreRef} onClick={() => void s.loadMore()} disabled={s.loadingMore} className="w-fit">
          {t.showMore}
        </Button>
      )}
      <output aria-live="polite" className="sr-only">
        {s.lastAdded ? fill(t.added, { n: s.lastAdded.count }) : ""}
      </output>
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
