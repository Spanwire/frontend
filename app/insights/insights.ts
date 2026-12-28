// The Insights page's hook: everything the person may read, from the hub's one search (searchEverything, Spanwire ADR 0121), newest
// first, 50 at a time, asked again with `after` while the hub says there is more. The page never sorts or merges: the hub's order counts.
// A hub without the search answers 404, and then the page says so; any other failure on the first page says the hub can't be reached. A 404
// or 403 while a workspace is asked for says that workspace isn't there, or the person isn't in it.
import { useCallback, useEffect, useRef, useState } from "react";
import { useDisplaySettings } from "next-app-kit-ui";
import { call } from "@/client/hub";
import type { Insight } from "@/client/types";
import type { Copy } from "@/components/copy";
import { dateKey } from "@/components/dates";
import { insightsHref, latestOnly, queryOf, type InsightsFilter } from "./filter";

/** The Insights copy, as the view reads it. */
export type InsightsCopy = Copy["insights"];

/** One day's rows, in the order given; only rows on the same day as the one before join it, so a day going on stays one group. */
export type DayGroup = { day: string; items: Insight[] };

/** Groups items by the reader's calendar day, in the order given, without sorting or merging days apart. */
export function byDay(items: Insight[], timeZone: string): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const item of items) {
    const day = dateKey(item.time, timeZone);
    const last = groups[groups.length - 1];
    if (last && last.day === day) {
      last.items.push(item);
    } else {
      groups.push({ day, items: [item] });
    }
  }
  return groups;
}

/** Who a row is about: its sender (the agent, when there is one) and, for a message, the recipients with a name. */
export function peopleOf(item: Insight): { from: string | null; to: string[] } {
  return {
    from: item.agent?.name ?? null,
    to: item.kind === "message" ? item.to.flatMap(r => (r.name ? [r.name] : [])) : [],
  };
}

/** How many insights were added by the last page, and the first of them, so the view can say so and move the focus there. */
export type Added = { count: number; firstId: string; at: number };

/** How many insights a page holds. */
const PAGE = 50;

/** How many insights a workspace's own page shows. */
const NEWEST = 5;

/** What the hub said to one page: its rows and where the next one starts, or why there are none: no Insights on this hub, a workspace that isn't there, or no answer. */
export type Answered = { status: "ready"; items: Insight[]; next: string | null } | { status: "unavailable" | "unreachable" | "noWorkspace" };

/** What the filters ask searchEverything for, besides limit and after. */
export type InsightsQuery = ReturnType<typeof queryOf>;

/** Asks one page: the first, or the one that starts at `after`, with the filters' query, `limit` rows (50 when left out). A 404 means this hub has no Insights yet, or, while a workspace is asked for, that workspace isn't there; a 403 with a workspace asked for says the same; any other failure, no answer. */
export async function askPage(query: InsightsQuery = {}, after?: string, limit: number = PAGE): Promise<Answered> {
  // Offline, the call rejects: the same as no answer.
  const r = await call("searchEverything", { query: { ...query, limit, after } }).catch(() => null);
  if (r?.ok) {
    return { status: "ready", items: r.value.items, next: r.value.next };
  }
  if (query.workspace && (r?.status === 404 || r?.status === 403)) {
    return { status: "noWorkspace" };
  }
  return { status: r?.status === 404 ? "unavailable" : "unreachable" };
}

/** How many a filter change left shown, and whether there is a next page, so the view can announce the count. */
export type Shown = { count: number; more: boolean; at: number };

/** The Insights page's state: the rows so far, whether there are more, and how the last ask went, for the filter in the address. */
export function useInsights(filter: InsightsFilter) {
  const [items, setItems] = useState<Insight[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable" | "unreachable" | "noWorkspace">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [lastAdded, setLastAdded] = useState<Added | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [settled, setSettled] = useState("");
  const serial = useRef(0);
  const latest = useRef(latestOnly<Answered>());
  const currentQuery = useRef<InsightsQuery>({});
  const hasShown = useRef(false);
  const timeZone = useDisplaySettings()?.timeZone ?? "UTC";
  const filterKey = insightsHref(filter);
  const refreshing = settled !== filterKey;

  /** Shows the first page's answer as the page's state, announcing the count when a filter change brought it. */
  const showFirst = useCallback((page: Answered, wasShown: boolean, key: string) => {
    setMoreFailed(false);
    setLastAdded(null);
    setShown(null);
    if (page.status === "ready") {
      setItems(page.items);
      setNext(page.next);
      if (wasShown) {
        serial.current += 1;
        setShown({ count: page.items.length, more: page.next !== null, at: serial.current });
      }
    }
    setStatus(page.status);
    setSettled(key);
    hasShown.current = true;
  }, []);

  useEffect(() => {
    latest.current.bump();
    const wasShown = hasShown.current;
    const query = queryOf(filter, new Date(), timeZone);
    currentQuery.current = query;
    void latest.current.run(() => askPage(query)).then(page => page && showFirst(page, wasShown, insightsHref(filter)));
  }, [filter, timeZone, showFirst]);

  /** Asks the first page again, showing the loading state while it is asked. */
  const retry = useCallback(() => {
    setStatus("loading");
    setMoreFailed(false);
    void latest.current.run(() => askPage(currentQuery.current)).then(page => page && showFirst(page, hasShown.current, insightsHref(filter)));
  }, [filter, showFirst]);

  /** Asks the next page with `after`, reusing the first page's query, adds its items below the ones there, and says how many were added. */
  const loadMore = useCallback(async () => {
    if (!next || loadingMore || refreshing) {
      return;
    }
    setLoadingMore(true);
    setMoreFailed(false);
    const page = await latest.current.run(() => askPage(currentQuery.current, next));
    setLoadingMore(false);
    if (!page || page.status !== "ready") {
      if (page) {
        setMoreFailed(true);
      }
      return;
    }
    setItems(before => [...before, ...page.items]);
    setNext(page.next);
    if (page.items.length) {
      serial.current += 1;
      setLastAdded({ count: page.items.length, firstId: page.items[0]!.id, at: serial.current });
    }
  }, [next, loadingMore, refreshing]);

  return { items, next, status, loadingMore, refreshing, moreFailed, lastAdded, shown, loadMore, retry };
}

/** The newest five things of one workspace, as the workspace's Insights tab shows them, or why they are not there. */
export function useWorkspaceInsights(workspace: string) {
  const [items, setItems] = useState<Insight[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "unreachable" | "noWorkspace">("loading");
  const latest = useRef(latestOnly<Answered>());

  /** Shows one answer as the tab's state, dropping a hub without Insights into the unreachable state. */
  const show = useCallback((page: Answered) => {
    if (page.status === "ready") {
      setItems(page.items);
      setStatus("ready");
    } else if (page.status === "noWorkspace") {
      setStatus("noWorkspace");
    } else {
      setStatus("unreachable");
    }
  }, []);

  /** Asks for the newest of this workspace. */
  const ask = useCallback(() => {
    void latest.current.run(() => askPage({ workspace }, undefined, NEWEST)).then(page => page && show(page));
  }, [workspace, show]);

  useEffect(() => {
    const gate = latest.current;
    ask();
    return () => gate.bump();
  }, [ask]);

  /** Asks again, showing the loading state while it is asked. */
  const retry = useCallback(() => {
    setStatus("loading");
    ask();
  }, [ask]);

  return { items, status, retry };
}
