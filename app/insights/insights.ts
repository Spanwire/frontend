// The Insights page's hook: everything the person may read, from the hub's one search (searchEverything, Spanwire ADR 0121), newest
// first, 50 at a time, asked again with `after` while the hub says there is more. The page never sorts or merges: the hub's order counts.
// A hub without the search answers 404, and then the page says so; any other failure on the first page says the hub can't be reached.
import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "@/client/hub";
import type { Insight } from "@/client/types";
import type { Copy } from "@/components/copy";

/** The Insights copy, as the view reads it. */
export type InsightsCopy = Copy["insights"];

/** The calendar day of an instant in a time zone, as 2026-12-26. */
const dayKey = (at: string, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(at));

/** One day's rows, in the order given; only rows on the same day as the one before join it, so a day going on stays one group. */
export type DayGroup = { day: string; items: Insight[] };

/** Groups items by the reader's calendar day, in the order given, without sorting or merging days apart. */
export function byDay(items: Insight[], timeZone: string): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const item of items) {
    const day = dayKey(item.time, timeZone);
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

/** What a first page that failed means: 404, this hub has no Insights yet; anything else, it can't be reached. */
const firstState = (status: number): "unavailable" | "unreachable" => (status === 404 ? "unavailable" : "unreachable");

/** How many insights were added by the last page, and the first of them, so the view can say so and move the focus there. */
export type Added = { count: number; firstId: string; at: number };

/** What the first page said: ready with its rows, or why the page says so instead. */
type FirstPage = { status: "ready"; items: Insight[]; next: string | null } | { status: "unavailable" | "unreachable" };

/** The Insights page's state: the rows so far, whether there are more, and how the last ask went. */
export function useInsights() {
  const [items, setItems] = useState<Insight[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable" | "unreachable">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [lastAdded, setLastAdded] = useState<Added | null>(null);
  const serial = useRef(0);

  /** Asks the first page, and what its answer means, without touching the state. */
  const fetchFirst = useCallback(async (): Promise<FirstPage> => {
    try {
      const r = await call("searchEverything", { query: { limit: 50 } });
      return r.ok ? { status: "ready", items: r.value.items, next: r.value.next } : { status: firstState(r.status) };
    } catch {
      return { status: "unreachable" };
    }
  }, []);

  /** Shows the first page's answer as the page's state. */
  const showFirst = useCallback((page: FirstPage) => {
    if (page.status === "ready") {
      setItems(page.items);
      setNext(page.next);
    }
    setStatus(page.status);
  }, []);

  useEffect(() => {
    let live = true;
    void fetchFirst().then(page => live && showFirst(page));
    return () => {
      live = false;
    };
  }, [fetchFirst, showFirst]);

  /** Asks the first page again, showing the loading state while it is asked. */
  const retry = useCallback(() => {
    setStatus("loading");
    setMoreFailed(false);
    void fetchFirst().then(showFirst);
  }, [fetchFirst, showFirst]);

  /** Asks the next page with `after`, adds its items below the ones there, and says how many were added. */
  const loadMore = useCallback(async () => {
    if (!next || loadingMore) {
      return;
    }
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const r = await call("searchEverything", { query: { limit: 50, after: next } });
      if (r.ok) {
        setItems(before => [...before, ...r.value.items]);
        setNext(r.value.next);
        if (r.value.items.length) {
          serial.current += 1;
          setLastAdded({ count: r.value.items.length, firstId: r.value.items[0]!.id, at: serial.current });
        }
      } else {
        setMoreFailed(true);
      }
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }, [next, loadingMore]);

  return { items, next, status, loadingMore, moreFailed, lastAdded, loadMore, retry };
}
