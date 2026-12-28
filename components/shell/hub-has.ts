// Whether the hub has a thing a hub from before its day answers 404 on: only a 404 says no; any other failure (offline, a 500, signed out)
// says nothing, and is asked again. One factory for every such question (tasks, insights), so the side bar hides a place only once the
// hub said it has no such thing, and nothing else changes.
import { useEffect, useState } from "react";
import type { Answer } from "@/client/hub";

/** How often a page asks again after an answer that said nothing. */
export const ASK_AGAIN_MS = 10_000;

/**
 * Asks with `ask` and hands each answer to `got`; an answer that said nothing (null) is asked again every ASK_AGAIN_MS until one does.
 * Returns what stops it, for an effect's cleanup.
 */
export function askUntilKnown<T>(ask: () => Promise<T | null>, got: (x: T | null) => void): () => void {
  let live = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const once = () => {
    ask().then(x => {
      if (!live) {
        return;
      }
      got(x);
      if (x === null) {
        timer = setTimeout(once, ASK_AGAIN_MS);
      }
    });
  };
  once();
  return () => {
    live = false;
    clearTimeout(timer);
  };
}

/** A question to the hub, answered as a success, a 404 or anything else. */
type Question<T> = () => Promise<Answer<T>>;

/**
 * The answer to one question: `has` asks it (true, false for a 404, or null when the answer said nothing; a yes or no is kept), `forget`
 * drops a kept answer, `useKnown` asks from a hook, and `useHas` is true only once the hub said yes.
 */
export function hubHas<T>(ask: Question<T>) {
  let known: boolean | undefined;
  let asking: Promise<boolean | null> | undefined;

  /** Asks the hub: true, false (it answered 404), or null when the answer said nothing; a yes or no is kept. */
  function has(): Promise<boolean | null> {
    if (known !== undefined) {
      return Promise.resolve(known);
    }
    asking ??= ask()
      .then(r => {
        asking = undefined;
        if (r.ok) {
          known = true;
        } else if (r.status === 404) {
          known = false;
        }
        return known ?? null;
      })
      .catch(() => {
        asking = undefined;
        return null;
      });
    return asking;
  }

  /** Forgets the answer, for tests. */
  function forget() {
    known = undefined;
    asking = undefined;
  }

  /** Whether the hub has it: undefined while asked, null after an answer that said nothing (asked again every 10 seconds). */
  function useKnown(): boolean | null | undefined {
    const [state, setState] = useState<boolean | null | undefined>(known);
    useEffect(() => askUntilKnown(has, setState), []);
    return state;
  }

  /** Whether the side bar shows it: only once the hub said it has it. */
  const useHas = (): boolean => useKnown() === true;

  return { has, forget, useKnown, useHas };
}
