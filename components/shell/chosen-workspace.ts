// The workspace chosen once, in the side bar (WEB #121): which one the address names, or all of them, remembered in this
// browser under "spanwire.workspace" as a workspace id, "all" or nothing — like pins.ts, across windows, and only for as long as
// storage allows in a private window. The pure choice and the addresses live here; only the hooks touch the browser.
import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "@/client/navigation";
import type { Workspace } from "@/client/types";
import { useWorkspaces } from "./person-workspaces";

const KEY = "spanwire.workspace";
const ALL = "all";
const INSIGHTS = "/insights";
const TASKS = "/tasks";
const WORKSPACES = "/workspaces";
const LISTENERS = new Set<() => void>();

/** Subscribes to the remembered choice, from this window or another (the storage event). */
function subscribe(changed: () => void) {
  LISTENERS.add(changed);
  window.addEventListener("storage", changed);
  return () => {
    LISTENERS.delete(changed);
    window.removeEventListener("storage", changed);
  };
}

/** The remembered choice as stored: a workspace id, "all", or null when nothing is remembered. */
function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** The remembered choice, or null when nothing is remembered. */
export function readRememberedChoice(): string | null {
  return stored();
}

/** Remembers a choice — a workspace id, or "all" for every workspace — and tells every list. */
export function rememberChoice(chosen: string | null) {
  const value = chosen ?? ALL;
  try {
    if (localStorage.getItem(KEY) === value) {
      return;
    }
    localStorage.setItem(KEY, value);
  } catch {
    // Private windows may refuse storage; the choice then lasts until the page reloads.
  }
  LISTENERS.forEach(f => f());
}

/** The remembered choice: a workspace id, "all", or null when nothing is remembered. */
export function useRememberedChoice(): string | null {
  return useSyncExternalStore(subscribe, stored, () => null);
}

/** Whether the address names a workspace's settings page, and that workspace's id. */
function settingsWorkspace(path: string): string | null {
  const m = /^\/workspaces\/([^/]+)\/settings$/.exec(path);
  return m ? decodeURIComponent(m[1]!) : null;
}

/** Whether an id is still known: always while the ids are unknown, else only when listed. */
function isKnown(id: string, ids: string[] | null): boolean {
  return ids === null || ids.includes(id);
}

/** The remembered choice as a workspace id, or null for all workspaces when none is remembered or it is no longer known. */
function rememberedId(remembered: string | null, ids: string[] | null): string | null {
  if (!remembered || remembered === ALL || !isKnown(remembered, ids)) {
    return null;
  }
  return remembered;
}

/** The workspace the page shows: a workspace id, or null for all workspaces. */
export function chosenOf({
  path,
  param,
  remembered,
  ids,
}: {
  path: string;
  param: string | null;
  remembered: string | null;
  ids: string[] | null;
}): string | null {
  if (path === INSIGHTS || path === TASKS) {
    return param && isKnown(param, ids) ? param : null;
  }
  if (path === "/") {
    if (param) {
      return isKnown(param, ids) ? param : null;
    }
    // With nothing remembered the overview shows the first workspace, so the menu names that one.
    return remembered === null ? (ids?.[0] ?? null) : rememberedId(remembered, ids);
  }
  const settings = settingsWorkspace(path);
  if (settings !== null) {
    return isKnown(settings, ids) ? settings : null;
  }
  if (path === WORKSPACES) {
    return null;
  }
  return rememberedId(remembered, ids);
}

/** Whether visiting a page makes its choice the remembered one: a settings page, and the first three kinds only with a workspace in the
 * address. Without one they show what was remembered or everything, and merely visiting them or the workspace list must not overwrite
 * it: "All workspaces" is remembered when it is picked in the menu. */
export function remembers(path: string, param: string | null): boolean {
  if (path === "/" || path === INSIGHTS || path === TASKS) {
    return param !== null;
  }
  return settingsWorkspace(path) !== null;
}

/** The chosen workspace's name, or the words for all of them while none is chosen or known. */
export function chosenName(workspaces: Workspace[] | null | undefined, chosen: string | null, all: string): string {
  return workspaces?.find(w => w.id === chosen)?.name ?? all;
}

/** Whether `path` is the Tasks page or a task's own page. */
function isTasksPath(path: string): boolean {
  return path === TASKS || path.startsWith(`${TASKS}/`);
}

/** The page a choice leads to: Insights and Tasks keep their own pages; all workspaces list, a workspace opens its overview. */
function hrefBase(path: string, id: string | null): string {
  if (path === INSIGHTS) {
    return INSIGHTS;
  }
  if (isTasksPath(path)) {
    return TASKS;
  }
  return id === null ? WORKSPACES : "/";
}

/** The address a workspace choice leads to from `path`: a workspace's page on the same kind of page, else its overview. */
export function hrefFor(path: string, id: string | null): string {
  const base = hrefBase(path, id);
  return id === null ? base : `${base}?workspace=${encodeURIComponent(id)}`;
}

/** The chosen workspace and the person's workspaces, remembering the choice a page's address makes. */
export function useChosenWorkspace(): { chosen: string | null; workspaces: Workspace[] | null | undefined } {
  const path = usePathname();
  const param = useSearchParams().get("workspace");
  const remembered = useRememberedChoice();
  const workspaces = useWorkspaces();
  const ids = workspaces ? workspaces.map(w => w.id) : null;
  const chosen = chosenOf({ path, param, remembered, ids });
  useEffect(() => {
    if (remembers(path, param)) {
      rememberChoice(chosen);
    }
  }, [path, param, chosen]);
  return { chosen, workspaces };
}
