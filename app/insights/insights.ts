// The Insights page's hook: everything the person may read, from the hub's one search (searchEverything, Spanwire ADR 0121), newest
// first, 50 at a time, asked again with `after` while the hub says there is more. The page never sorts or merges: the hub's order counts.
// A hub without the search answers 404, and then the page says so; any other failure on the first page says the hub can't be reached.
import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "@/client/hub";
import type { Insight } from "@/client/types";
import type { Copy } from "@/components/copy";
import { dateKey } from "@/components/dates";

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

/** What the hub said to one page: its rows and where the next one starts, or why there are none: no Insights on this hub, or no answer. */
export type Answered = { status: "ready"; items: Insight[]; next: string | null } | { status: "unavailable" | "unreachable" };

/** Asks one page: the first, or the one that starts at `after`. A 404 means this hub has no Insights yet; any other failure, no answer. */
export async function askPage(after?: string): Promise<Answered> {
  // Offline, the call rejects: the same as no answer.
  const r = await call("searchEverything", { query: { limit: PAGE, after } }).catch(() => null);
  if (r?.ok) {
    return { status: "ready", items: r.value.items, next: r.value.next };
  }
  return { status: r?.status === 404 ? "unavailable" : "unreachable" };
}

/** The Insights page's state: the rows so far, whether there are more, and how the last ask went. */
export function useInsights() {
  const [items, setItems] = useState<Insight[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable" | "unreachable">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [lastAdded, setLastAdded] = useState<Added | null>(null);
  const serial = useRef(0);

  /** Shows the first page's answer as the page's state. */
  const showFirst = useCallback((page: Answered) => {
    if (page.status === "ready") {
      setItems(page.items);
      setNext(page.next);
    }
    setStatus(page.status);
  }, []);

  useEffect(() => {
    let live = true;
    void askPage().then(page => live && showFirst(page));
    return () => {
      live = false;
    };
  }, [showFirst]);

  /** Asks the first page again, showing the loading state while it is asked. */
  const retry = useCallback(() => {
    setStatus("loading");
    setMoreFailed(false);
    void askPage().then(showFirst);
  }, [showFirst]);

  /** Asks the next page with `after`, adds its items below the ones there, and says how many were added. */
  const loadMore = useCallback(async () => {
    if (!next || loadingMore) {
      return;
    }
    setLoadingMore(true);
    setMoreFailed(false);
    const page = await askPage(next);
    setLoadingMore(false);
    if (page.status !== "ready") {
      setMoreFailed(true);
      return;
    }
    setItems(before => [...before, ...page.items]);
    setNext(page.next);
    if (page.items.length) {
      serial.current += 1;
      setLastAdded({ count: page.items.length, firstId: page.items[0]!.id, at: serial.current });
    }
  }, [next, loadingMore]);

  return { items, next, status, loadingMore, moreFailed, lastAdded, loadMore, retry };
}
