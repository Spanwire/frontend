// The hook of GitHub in a workspace's Settings (Spanwire/web #94): reads the connection and the workspace's repositories, again after every
// change, and saves the choice. It runs inside the page's shell, whose toasts it uses.
import { useCallback, useEffect, useRef, useState } from "react";
import { CHANGED } from "@/client/hub";
import type { Copy } from "@/components/copy";
import { useToast } from "@/components/shell/Toasts";
import { failureText } from "./github";
import { readReachable, readWorkspace, saveFeeds, type Reachable, type WorkspaceRead } from "./workspace-github";

/** What the part shows and does; `read` is null while unknown or without the plugin, `reachable` null until listed. */
export type WorkspaceGithubState = {
  read: WorkspaceRead | null;
  /** True once the first read is over, whatever it found. */
  known: boolean;
  reachable: Reachable | null;
  busy: boolean;
  save: (places: string[]) => void;
  retry: () => void;
};

/** Reads, then for a connected person the repositories to choose from; an answer overtaken by a newer read is dropped. */
function useRead(workspace: string) {
  const [read, setRead] = useState<WorkspaceRead | null>(null);
  const [known, setKnown] = useState(false);
  const [reachable, setReachable] = useState<Reachable | null>(null);
  const newest = useRef(0);
  const last = useRef<WorkspaceRead | null>(null);
  const load = useCallback(async () => {
    const asked = ++newest.current;
    const next = await readWorkspace(workspace, last.current);
    if (asked !== newest.current) {
      return;
    }
    last.current = next;
    setRead(next);
    setKnown(true);
    const found = next?.connected ? await readReachable() : null;
    if (asked === newest.current) {
      setReachable(found);
    }
  }, [workspace]);
  useEffect(() => {
    const again = () => void load();
    again();
    window.addEventListener(CHANGED, again);
    return () => window.removeEventListener(CHANGED, again);
  }, [load]);
  const retry = useCallback(() => {
    setReachable(null);
    void load();
  }, [load]);
  return { read, known, reachable, retry };
}

/** What GitHub in a workspace's Settings shows and does. */
export function useWorkspaceGithub(t: Copy, workspace: string): WorkspaceGithubState {
  const { read, known, reachable, retry } = useRead(workspace);
  const [busy, setBusy] = useState(false);
  const say = useToast();
  const save = useCallback(
    (places: string[]) => {
      setBusy(true);
      void saveFeeds(workspace, places).then(r => {
        setBusy(false);
        say(r.ok, r.ok ? t.github.workspace.saved : `${t.failed} ${failureText(t, r)}`);
      });
    },
    [workspace, say, t],
  );
  return { read, known, reachable, busy, save, retry };
}
