// The Insights page's filters, kept in the address: the words, the kind, the workspace and the span, and what the hub is sent for them.
// Pure, so the address round-trips and the time spans can be tested without a page.
import type { Insight } from "@/client/types";

/** The spans the address knows: a night, the last day, or the last week. */
export type InsightsSpan = "night" | "day" | "week";

/** The filters in the address: the words, and each of the rest left out when it means everything. */
export type InsightsFilter = { q: string; kind?: Insight["kind"]; workspace?: string; span?: InsightsSpan };

const KINDS: readonly Insight["kind"][] = ["message", "task", "entry"];

const SPANS: readonly InsightsSpan[] = ["night", "day", "week"];

/** The filter the address asks for: an unknown kind or span counts as none, and empty values are left out. */
export function filterOf(params: URLSearchParams): InsightsFilter {
  const kind = params.get("kind");
  const span = params.get("span");
  const workspace = params.get("workspace");
  return {
    q: params.get("q") ?? "",
    ...(kind && KINDS.includes(kind as Insight["kind"]) ? { kind: kind as Insight["kind"] } : {}),
    ...(workspace ? { workspace } : {}),
    ...(span && SPANS.includes(span as InsightsSpan) ? { span: span as InsightsSpan } : {}),
  };
}

/** The page's address for a filter and, with `id`, the chosen row, in the order q, kind, workspace, span, id, empty values left out. */
export function insightsHref(filter: InsightsFilter, id?: string): string {
  const params = new URLSearchParams();
  if (filter.q) {
    params.set("q", filter.q);
  }
  if (filter.kind) {
    params.set("kind", filter.kind);
  }
  if (filter.workspace) {
    params.set("workspace", filter.workspace);
  }
  if (filter.span) {
    params.set("span", filter.span);
  }
  if (id) {
    params.set("id", id);
  }
  return params.size ? `/insights?${params}` : "/insights";
}

/** Whether a filter narrows anything: the words, or any of the rest. */
export function hasInsightsFilter(filter: InsightsFilter): boolean {
  return filter.q !== "" || filter.kind !== undefined || filter.workspace !== undefined || filter.span !== undefined;
}

/** The parts of an instant on the wall clock in a time zone, as the calendar gives them. */
function wallParts(at: Date, timeZone: string): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(at);
  const get = (type: string): number => Number(parts.find(p => p.type === type)?.value ?? 0);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour") % 24, minute: get("minute"), second: get("second") };
}

/** How far the zone's wall clock runs from UTC at an instant, in milliseconds. */
function zoneOffsetMs(at: Date, timeZone: string): number {
  const p = wallParts(at, timeZone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - at.getTime();
}

/** The instant a wall-clock time in a time zone falls on, worked out from the zone's own clock, so the days the clocks change are right. */
function zonedInstant(year: number, month: number, day: number, hour: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, hour);
  const first = new Date(guess - zoneOffsetMs(new Date(guess), timeZone));
  return new Date(guess - zoneOffsetMs(first, timeZone));
}

/** The calendar day before a wall-clock date, as year, month and day, across month and year ends. */
function dayBefore(year: number, month: number, day: number): { year: number; month: number; day: number } {
  const before = new Date(Date.UTC(year, month - 1, day - 1));
  return { year: before.getUTCFullYear(), month: before.getUTCMonth() + 1, day: before.getUTCDate() };
}

/** The start and end of a span in the reader's time zone; day and week are the last hours or days without an end, and a night runs from 22:00 yesterday to 07:00 today, with no end before 07:00. */
export function spanOf(span: InsightsSpan | undefined, now: Date, timeZone: string): { since?: Date; until?: Date } {
  if (!span) {
    return {};
  }
  if (span === "day") {
    return { since: new Date(now.getTime() - 24 * 60 * 60 * 1000) };
  }
  if (span === "week") {
    return { since: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) };
  }
  const today = wallParts(now, timeZone);
  const yesterday = dayBefore(today.year, today.month, today.day);
  const since = zonedInstant(yesterday.year, yesterday.month, yesterday.day, 22, timeZone);
  if (today.hour < 7) {
    return { since };
  }
  return { since, until: zonedInstant(today.year, today.month, today.day, 7, timeZone) };
}

/** What searchEverything is sent besides limit and after, for a filter: the words, the kind and the workspace as given, and the span as times. */
export function queryOf(
  filter: InsightsFilter,
  now: Date,
  timeZone: string,
): { words?: string; kind?: Insight["kind"]; workspace?: string; since?: string; until?: string } {
  const span = spanOf(filter.span, now, timeZone);
  return {
    ...(filter.q ? { words: filter.q } : {}),
    ...(filter.kind ? { kind: filter.kind } : {}),
    ...(filter.workspace ? { workspace: filter.workspace } : {}),
    ...(span.since ? { since: span.since.toISOString() } : {}),
    ...(span.until ? { until: span.until.toISOString() } : {}),
  };
}

/** Runs questions and keeps only the newest answer: an older question's answer is dropped, and a bump drops every question still on its way. */
export function latestOnly<T>() {
  let serial = 0;

  /** Runs `ask` and resolves its answer, or null when a newer question or a bump came first. */
  const run = async (ask: () => Promise<T>): Promise<T | null> => {
    const mine = ++serial;
    const answer = await ask();
    return mine === serial ? answer : null;
  };

  /** Drops every question still on its way, so a filter change silences an older "Show more" too. */
  const bump = () => {
    serial += 1;
  };

  return { run, bump };
}
