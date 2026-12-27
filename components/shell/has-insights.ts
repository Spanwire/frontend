// Whether the hub has Insights: a hub from before the one search answers 404 on /api/v1/search, and then the side bar shows no Insights
// and nothing else changes. The asking and keeping live in hub-has.ts, shared with tasks.
import { call } from "@/client/hub";
import { hubHas } from "./hub-has";

/** The insights question, asked of the hub through hub-has. */
const INSIGHTS = hubHas(() => call("searchEverything", { query: { limit: 1 } }));

/** Asks the hub whether it has Insights: true, false (it answered 404), or null when the answer said nothing; a yes or no is kept. */
export function hasInsights(): Promise<boolean | null> {
  return INSIGHTS.has();
}

/** Forgets the answer, for tests. */
export function forgetInsights() {
  INSIGHTS.forget();
}

/** Whether the hub has Insights: undefined while asked, null after an answer that said nothing (asked again every 10 seconds). */
export function useInsightsKnown(): boolean | null | undefined {
  return INSIGHTS.useKnown();
}

/** Whether the side bar shows Insights: only once the hub said it has them. */
export const useHasInsights = (): boolean => useInsightsKnown() === true;
