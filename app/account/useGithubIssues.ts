// The hook of picking an issue (Spanwire/web #95): whether the hub offers it, the chosen repository's open issues, and putting one on the
// chosen workspace's board.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Copy } from "@/components/copy";
import { useToast } from "@/components/shell/Toasts";
import { failureText } from "./github";
import { offersIssues, pickIssue, readIssues, type OpenIssue, type PickedIssue } from "./github-issues";

/** The chosen repository's open issues as far as they are read. */
export type Listing = {
  place: string;
  issues: OpenIssue[];
  reading: boolean;
  /** Why reading stopped early, or null. */
  refusal: { status: number; error: string } | null;
};

/** What picking an issue shows and does. */
export type GithubIssuesState = {
  /** false at a hub from before picking: then nothing is shown. */
  offered: boolean;
  listing: Listing | null;
  /** The issues put on a board here, by `pickedKey`. */
  picked: Record<string, PickedIssue>;
  busy: boolean;
  /** Lists a repository's open issues; "" lists none. */
  show: (place: string) => void;
  pick: (workspace: string, issue: string) => void;
};

/** One issue on one board. */
export const pickedKey = (workspace: string, issue: string): string => `${workspace} ${issue}`;

/** Reads the chosen repository's issues; what a newer choice overtook is dropped, and no more of it is read. */
function useListing() {
  const [listing, setListing] = useState<Listing | null>(null);
  const newest = useRef(0);
  const show = useCallback((place: string) => {
    const asked = ++newest.current;
    const wanted = () => asked === newest.current;
    setListing(place ? { place, issues: [], reading: true, refusal: null } : null);
    if (!place) {
      return;
    }
    const found = (issues: OpenIssue[]) => setListing(l => l && { ...l, issues: [...l.issues, ...issues] });
    void readIssues(place, found, wanted).then(r => {
      if (wanted()) {
        setListing(l => l && { ...l, reading: false, refusal: r.ok ? null : r });
      }
    });
  }, []);
  // Leaving the page ends the reading.
  useEffect(
    () => () => {
      newest.current++;
    },
    [],
  );
  return { listing, show };
}

/** What picking an issue shows and does. */
export function useGithubIssues(t: Copy): GithubIssuesState {
  const [offered, setOffered] = useState(false);
  const [picked, setPicked] = useState<Record<string, PickedIssue>>({});
  const [busy, setBusy] = useState(false);
  const say = useToast();
  const { listing, show } = useListing();
  useEffect(() => {
    void offersIssues().then(setOffered);
  }, []);
  const place = listing?.place;
  const pick = useCallback(
    (workspace: string, issue: string) => {
      if (!place) {
        return;
      }
      setBusy(true);
      void pickIssue(workspace, place, issue).then(r => {
        setBusy(false);
        if (r.ok) {
          setPicked(p => ({ ...p, [pickedKey(workspace, issue)]: r }));
        } else {
          say(false, `${t.failed} ${failureText(t, r)}`);
        }
      });
    },
    [place, say, t],
  );
  return { offered, listing, picked, busy, show, pick };
}
