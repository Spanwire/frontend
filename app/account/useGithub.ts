// The GitHub card's hook (Spanwire/web #94): reads the connection, and again after every change; says how a return from GitHub ended; and
// does what the card's buttons ask, through github.ts. It runs inside the page's shell, whose toasts it uses.
import { useCallback, useEffect, useRef, useState } from "react";
import { CHANGED, nativeHub } from "@/client/hub";
import { useRouter, useSearchParams } from "@/client/navigation";
import type { Copy } from "@/components/copy";
import { useToast } from "@/components/shell/Toasts";
import {
  disconnect,
  failureText,
  postForm,
  readGithub,
  readPlaces,
  returnOf,
  saveChoice,
  startConnection,
  startSetup,
  type GithubDone,
  type GithubPlaces,
  type GithubRead,
  type GithubReturn,
} from "./github";

/** What the card shows and does; `read` is null while unknown or without the plugin, `places` null until listed. */
export type Github = {
  read: GithubRead | null;
  places: GithubPlaces | null;
  busy: boolean;
  /** In Spanwire's app, where the hub refuses to set up or connect: both are done in a browser. */
  inApp: boolean;
  setUp: (organization: string) => void;
  connect: (workspaces: string[]) => void;
  save: (places: string[], workspaces: string[]) => void;
  disconnect: () => void;
  retry: () => void;
};

/** The toast for a return from GitHub. */
export function returnText(t: Copy["github"], { step, result }: GithubReturn): string {
  return t.returned[step][result];
}

type Refused = (r: { status: number; error: string }) => void;

/** Reads the card, then for a connected person the repositories; an answer overtaken by a newer read is dropped. */
function useGithubRead() {
  const [read, setRead] = useState<GithubRead | null>(null);
  const [places, setPlaces] = useState<GithubPlaces | null>(null);
  const newest = useRef(0);
  const last = useRef<GithubRead | null>(null);
  const load = useCallback(async () => {
    const asked = ++newest.current;
    const next = await readGithub(last.current);
    if (asked !== newest.current) {
      return;
    }
    last.current = next;
    setRead(next);
    const found = next?.connected ? await readPlaces() : null;
    if (asked === newest.current) {
      setPlaces(found);
    }
  }, []);
  useEffect(() => {
    const again = () => void load();
    again();
    window.addEventListener(CHANGED, again);
    return () => window.removeEventListener(CHANGED, again);
  }, [load]);
  const retry = useCallback(() => {
    setPlaces(null);
    void load();
  }, [load]);
  return { read, places, retry };
}

/** Says once how a return from GitHub ended, and takes it out of the address. */
function useReturn(t: Copy) {
  const params = useSearchParams();
  const router = useRouter();
  const say = useToast();
  const said = useRef(false);
  useEffect(() => {
    const back = returnOf(params);
    if (!back || said.current) {
      return;
    }
    said.current = true;
    say(back.result === "done", returnText(t.github, back));
    router.replace("/account");
  }, [params, router, say, t]);
}

/** Busy from a button's press until the hub answered, or while the browser leaves for GitHub. */
function useLeaving(t: Copy) {
  const [busy, setBusy] = useState(false);
  const say = useToast();
  // Back from GitHub with the browser's button, the page may come from its cache, still busy with leaving.
  useEffect(() => {
    const shown = () => setBusy(false);
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
  }, []);
  const refused = useCallback<Refused>(r => say(false, `${t.failed} ${failureText(t, r)}`), [say, t]);
  return { busy, setBusy, refused, say };
}

/** Runs what ends on GitHub: busy until the browser leaves, or the hub refused. */
function leave<T>(action: Promise<GithubDone<T>>, go: (to: T) => void, setBusy: (busy: boolean) => void, refused: Refused) {
  setBusy(true);
  void action.then(r => {
    if (r.ok) {
      go(r);
    } else {
      setBusy(false);
      refused(r);
    }
  });
}

/** The buttons that leave for GitHub: making the App, and signing in. */
function useToGithub(setBusy: (busy: boolean) => void, refused: Refused) {
  const setUp = useCallback((organization: string) => leave(startSetup(organization), r => postForm(r.url, r.fields), setBusy, refused), [setBusy, refused]);
  const connect = useCallback(
    (workspaces: string[]) => leave(startConnection(workspaces), r => window.location.assign(r.url), setBusy, refused),
    [setBusy, refused],
  );
  return { setUp, connect };
}

/** What the GitHub card shows and does. */
export function useGithub(t: Copy): Github {
  const { read, places, retry } = useGithubRead();
  const { busy, setBusy, refused, say } = useLeaving(t);
  const { setUp, connect } = useToGithub(setBusy, refused);
  useReturn(t);
  /** Runs an action that stays on the page, and says how it went. */
  const act = useCallback(
    (action: Promise<GithubDone>, done: string) => {
      setBusy(true);
      void action.then(r => {
        setBusy(false);
        if (r.ok) {
          say(true, done);
        } else {
          refused(r);
        }
      });
    },
    [setBusy, refused, say],
  );
  const save = useCallback((chosen: string[], workspaces: string[]) => act(saveChoice(chosen, workspaces), t.github.saved), [act, t]);
  const end = useCallback(() => act(disconnect(), t.github.disconnected), [act, t]);
  return { read, places, busy, inApp: nativeHub() !== undefined, setUp, connect, save, disconnect: end, retry };
}
