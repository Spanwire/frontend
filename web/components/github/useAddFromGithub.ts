// Adding a GitHub issue from the Tasks page (WEB #149): whether the hub offers it and the person feeds the workspace, the open issues of
// every feeding repository, and putting one on the board.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Copy } from "@/components/copy";
import { useToast } from "@/components/shell/Toasts";
import { failureText } from "./github";
import { offersIssues, pickIssue, readIssues, type OpenIssue, type PickedIssue } from "./github-issues";
import { readWorkspace, type WorkspaceRead } from "./workspace-github";

/** One feeding repository's open issues as far as they are read. */
export type IssueListing = {
  place: string;
  issues: OpenIssue[];
  reading: boolean;
  /** Why reading stopped early, or null. */
  refusal: { status: number; error: string } | null;
};

/** One open issue together with the repository it came from. */
export type BoardIssue = { place: string; issue: OpenIssue };

/** Who does a task put from an issue: the hub's automatic choice (a local agent first), or Claude Code. */
export type AgentChoice = "automatic" | "claude-code";

/** What adding an issue from GitHub shows and does. */
export type AddFromGithubState = {
  /** The plugin offers issues, the person is connected, and at least one repository feeds the workspace. */
  visible: boolean;
  feeds: string[];
  open: boolean;
  listings: IssueListing[];
  query: string;
  /** The repository to show, or "" for all of them. */
  repo: string;
  /** Who does the tasks put from here. */
  agent: AgentChoice;
  /** The issues put on this workspace's board, by their key. */
  picked: Record<string, PickedIssue>;
  busy: boolean;
  openDialog: () => void;
  closeDialog: () => void;
  retry: (place: string) => void;
  pick: (place: string, issue: string) => void;
  setQuery: (query: string) => void;
  setRepo: (repo: string) => void;
  setAgent: (agent: AgentChoice) => void;
};

/** The issues narrowed by the text filter, in listing order. */
export function narrowIssues(listings: IssueListing[], query: string): BoardIssue[] {
  const needle = query.trim().toLowerCase();
  return listings.flatMap(listing =>
    listing.issues
      .filter(issue => !needle || issue.title.toLowerCase().includes(needle) || issue.key.toLowerCase().includes(needle))
      .map(issue => ({ place: listing.place, issue })),
  );
}

/** The gate's read: the workspace's read, whether the hub offers issues, and the feeds for a connected person. */
async function readGate(workspace: string): Promise<{ read: WorkspaceRead | null; offered: boolean; feeds: string[] }> {
  const [found, can] = await Promise.all([readWorkspace(workspace), offersIssues()]);
  return {
    read: found === "unreadable" ? null : found,
    offered: can,
    feeds: found !== "unreadable" && found?.connected ? found.feeds : [],
  };
}

/** Whether the button may show, from the workspace's read and whether the hub offers issues, re-read when the dialog opens. */
function useGate(workspace: string) {
  const [read, setRead] = useState<WorkspaceRead | null>(null);
  const [offered, setOffered] = useState(false);
  /** Re-reads the connection and the feeds, and returns the feeds for a connected person. */
  const refresh = useCallback(async (): Promise<string[]> => {
    const gate = await readGate(workspace);
    setRead(gate.read);
    setOffered(gate.offered);
    return gate.feeds;
  }, [workspace]);
  useEffect(() => {
    let cancelled = false;
    void readGate(workspace).then(gate => {
      if (!cancelled) {
        setRead(gate.read);
        setOffered(gate.offered);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [workspace]);
  const feeds = read?.connected ? read.feeds : [];
  return { visible: offered && read?.connected === true && feeds.length > 0, feeds, refresh };
}

/** The listings with the given repositories reset to reading, keeping the others when not replacing. */
function resetListings(current: IssueListing[], places: string[], replace: boolean): IssueListing[] {
  const fresh = (place: string): IssueListing => ({ place, issues: [], reading: true, refusal: null });
  if (replace) {
    return places.map(fresh);
  }
  const kept = current.map(listing => (places.includes(listing.place) ? fresh(listing.place) : listing));
  return [...kept, ...places.filter(place => !current.some(listing => listing.place === place)).map(fresh)];
}

/** Reads one repository's issues into the listings, unless a newer load has taken over. */
function readPlace(workspace: string, place: string, wanted: () => boolean, setListings: (update: (current: IssueListing[]) => IssueListing[]) => void) {
  const found = (issues: OpenIssue[]) => {
    if (wanted()) {
      setListings(current => current.map(listing => (listing.place === place ? { ...listing, issues: [...listing.issues, ...issues] } : listing)));
    }
  };
  void readIssues(workspace, place, found, wanted).then(r => {
    if (wanted()) {
      setListings(current => current.map(listing => (listing.place === place ? { ...listing, reading: false, refusal: r.ok ? null : r } : listing)));
    }
  });
}

/** Reads repositories' issues, replacing the listings when opening and only one when retrying, each repository on its own generation. */
function useListings(workspace: string) {
  const [listings, setListings] = useState<IssueListing[]>([]);
  const generations = useRef(new Map<string, number>());
  const load = useCallback(
    (places: string[], replace: boolean) => {
      setListings(current => resetListings(current, places, replace));
      places.forEach(place => {
        const token = (generations.current.get(place) ?? 0) + 1;
        generations.current.set(place, token);
        readPlace(workspace, place, () => generations.current.get(place) === token, setListings);
      });
    },
    [workspace],
  );
  return { listings, load };
}

/** Putting an issue on the board, saying what went wrong as a toast. Automatic asks the hub without a coding agent. */
function usePicking(t: Copy, workspace: string, agent: AgentChoice) {
  const [picked, setPicked] = useState<Record<string, PickedIssue>>({});
  const [busy, setBusy] = useState(false);
  const say = useToast();
  const pick = useCallback(
    (place: string, issue: string) => {
      setBusy(true);
      void pickIssue(workspace, place, issue, agent === "claude-code" ? "claude-code" : undefined).then(r => {
        setBusy(false);
        if (r.ok) {
          setPicked(p => ({ ...p, [issue]: r }));
        } else {
          say(false, `${t.failed} ${failureText(t, r)}`);
        }
      });
    },
    [workspace, agent, say, t],
  );
  return { picked, busy, pick };
}

/** What adding an issue from GitHub shows and does; the feeds are read on mounting and again when the dialog opens. */
export function useAddFromGithub(t: Copy, workspace: string): AddFromGithubState {
  const { visible, feeds, refresh } = useGate(workspace);
  const { listings, load } = useListings(workspace);
  const [agent, setAgent] = useState<AgentChoice>("automatic");
  const { picked, busy, pick } = usePicking(t, workspace, agent);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [repo, setRepo] = useState("");
  const openDialog = useCallback(() => {
    setOpen(true);
    void refresh().then(fresh => load(fresh, true));
  }, [refresh, load]);
  const closeDialog = useCallback(() => setOpen(false), []);
  const retry = useCallback((place: string) => load([place], false), [load]);
  return { visible, feeds, open, listings, query, repo, agent, picked, busy, openDialog, closeDialog, retry, pick, setQuery, setRepo, setAgent };
}
