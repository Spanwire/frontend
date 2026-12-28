import Link from "@/components/Link";
import type { ReactNode } from "react";
import { Mark } from "@/brand/Logo";
import { localPlatform } from "@/client/local";
import type { Copy } from "@/components/copy";
import { Icon, NAV_ICONS } from "@/components/icons";
import { cn } from "@/lib/utils";
import { NewMenu } from "./NewMenu";
import { chosenName, hrefFor, useChosenWorkspace } from "./chosen-workspace";
import type { NavKey } from "./nav";
import type { Found } from "./search";
import { SearchField } from "./SearchField";
import { SIDE_CURRENT, SIDE_LIST, SIDE_ROW } from "./side";
import { SideLists as Lists } from "./SideLists";
import { WorkspaceMenu } from "./WorkspaceMenu";

export type { SideGroups, SideItem } from "./SideLists";

/** What the side bar lists: the sessions and chats waiting on the person, the rest by when they last moved (newest first), and where New → Session goes. */
export type { SideLists } from "./side-lists";
import type { SideLists } from "./side-lists";

/** Where the person is, so the side bar marks it: the page's place and address. */
export type SideHere = { nav?: NavKey; href?: string };

/** One place in a list: its nav key, address, icon and words, and any other nav keys that mark it. */
type PlaceRow = { key: NavKey; href: string; icon: (typeof NAV_ICONS)[NavKey]; label: string; also?: NavKey[] };

/** A place as a row with its icon; the one the page belongs to is marked. */
function Place({ place, here }: { place: PlaceRow; here: SideHere }) {
  const current = !here.href && !!here.nav && (here.nav === place.key || place.also?.includes(here.nav));
  return (
    <li>
      <Link href={place.href} aria-current={current ? "page" : undefined} className={cn(SIDE_ROW, current && SIDE_CURRENT)}>
        <Icon icon={place.icon} className="self-center! transform-none! text-muted-foreground" />
        {place.label}
      </Link>
    </li>
  );
}

/** The chosen workspace's places: Overview, then Insights and Tasks only where the hub has them, then Settings when one is chosen. */
function workspacePlaces(t: Copy, chosen: string | null, tasks: boolean, insights: boolean): PlaceRow[] {
  const q = chosen ? `?workspace=${encodeURIComponent(chosen)}` : "";
  return [
    { key: "overview", href: hrefFor("/", chosen), icon: NAV_ICONS.overview, label: t.nav.overview, also: ["workspaces"] },
    ...(insights ? [{ key: "insights" as const, href: `/insights${q}`, icon: NAV_ICONS.insights, label: t.nav.insights }] : []),
    ...(tasks ? [{ key: "tasks" as const, href: `/tasks${q}`, icon: NAV_ICONS.tasks, label: t.nav.tasks }] : []),
    ...(chosen
      ? [{ key: "settings" as const, href: `/workspaces/${encodeURIComponent(chosen)}/settings`, icon: NAV_ICONS.settings, label: t.shell.settings }]
      : []),
  ];
}

/** The person's own places, apart from the chosen workspace: Agents, then Stations. */
const YOUR_PLACES: { key: "agents" | "stations"; href: string; icon: (typeof NAV_ICONS)["agents"]; label: string }[] = [
  { key: "agents", href: "/agents", icon: NAV_ICONS.agents, label: "" },
  { key: "stations", href: "/sessions", icon: NAV_ICONS.stations, label: "" },
];

/** The two lists of places: the chosen workspace's, under its menu, and the person's own below a separator. */
function Places({
  t,
  here,
  chosen,
  workspaces,
  tasks,
  insights,
}: {
  t: Copy;
  here: SideHere;
  chosen: string | null;
  workspaces: Parameters<typeof WorkspaceMenu>[0]["workspaces"];
  tasks: boolean;
  insights: boolean;
}) {
  const firstLabel = chosenName(workspaces, chosen, t.shell.allWorkspaces);
  const yours = YOUR_PLACES.map(p => ({ ...p, label: t.nav[p.key] }));
  return (
    <>
      <ul aria-label={firstLabel} className={SIDE_LIST}>
        <li>
          <WorkspaceMenu t={t} workspaces={workspaces} chosen={chosen} />
        </li>
        {workspacePlaces(t, chosen, tasks, insights).map(p => (
          <Place key={p.key} place={p} here={here} />
        ))}
      </ul>
      <div aria-hidden="true" className="border-t border-border mx-2 my-1" />
      <ul aria-label={t.shell.yours} className={SIDE_LIST}>
        {yours.map(p => (
          <Place key={p.key} place={p} here={here} />
        ))}
      </ul>
    </>
  );
}

/** New's words: its three choices and what each makes. */
function newWords(t: Copy) {
  const s = t.shell;
  return {
    label: s.newMenu,
    message: s.newMessage,
    messageHint: s.newMessageHint,
    session: s.newSession,
    sessionHint: s.newSessionHint,
    agent: s.newAgent,
    agentHint: s.newAgentHint,
  };
}

/** The recent list's words. */
function recentWords(t: Copy) {
  const s = t.shell;
  return {
    needsYou: s.needsYouSection,
    pinned: s.pinnedSection,
    working: s.workingSection,
    idle: s.idleSection,
    stopped: s.stoppedSection,
    chats: s.chatsSection,
    more: s.showMore,
    less: s.showLess,
    pin: s.pin,
    unpin: s.unpin,
    waits: s.tagWaits,
    terminal: s.inTerminal,
    local: s.onThisMac[localPlatform() ?? "macos"],
    unsaved: s.tagUnsaved,
  };
}

/** The search results' words. */
function resultWords(t: Copy) {
  const s = t.shell;
  return {
    sessions: s.searchSessions,
    messages: s.searchMessages,
    tasks: s.searchTasks,
    entries: s.searchEntries,
    all: s.searchAll,
    nothing: s.searchNothing,
    searching: s.searching,
    results: s.searchResults,
  };
}

/** Each session state in words, for a found session. */
const statesOf = (t: Copy): Record<string, string> => ({
  ...Object.fromEntries(
    Object.entries(t.sessions)
      .filter(([k]) => k.startsWith("state_"))
      .map(([k, v]) => [k.slice("state_".length), String(v)]),
  ),
  archived: t.sessions.archiveFilter,
});

type SidebarProps = {
  t: Copy;
  here: SideHere;
  lists: SideLists;
  top: ReactNode;
  foot: ReactNode;
  search: (q: string) => Promise<Found>;
  /** Whether the hub has tasks, so Tasks is one of the places. */
  tasks?: boolean;
  /** Whether the hub has Insights, so Insights is one of the places. */
  insights?: boolean;
};

/**
 * The side bar (ADR 0059), as in the Claude and ChatGPT apps: the mark and the notifications (`top`); New and Search; the chosen
 * workspace's places and the person's own; what they pinned, their sessions by state and their chats; their account at the
 * bottom (`foot`). A desktop shows it beside the page, a phone in a drawer. Its colour fills the edges it stands at, its rows keep the safe areas free.
 */
export function Sidebar({ t, here, lists, top, foot, search, tasks = false, insights = false }: SidebarProps) {
  const s = t.shell;
  const { chosen, workspaces } = useChosenWorkspace();
  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar pt-(--safe-top) pl-(--safe-left) text-sidebar-foreground">
      <div data-tauri-drag-region className="window-top flex items-center justify-between gap-2 py-3 pr-2 pl-4 max-nav:pr-12">
        <Link href="/" aria-label={s.home} className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.01em] max-nav:text-[22px]">
          <Mark className="h-5 w-auto max-nav:h-6" />
          <span aria-hidden="true" className="window-brand">
            {s.brand}
          </span>
        </Link>
        {top}
      </div>
      <div className="grid gap-px px-2 pb-px">
        <NewMenu t={newWords(t)} sessionHref={lists.newSession} className={SIDE_ROW} />
      </div>
      <SearchField
        label={s.search}
        placeholder={s.searchPlaceholder}
        shortcut={s.searchKey}
        className={SIDE_ROW}
        search={search}
        states={statesOf(t)}
        taskStates={t.tasks.states}
        words={resultWords(t)}
      >
        <nav aria-label={s.navigation} className="min-h-0 flex-1 overflow-y-auto pb-3">
          <Places t={t} here={here} chosen={chosen} workspaces={workspaces} tasks={tasks} insights={insights} />
          <Lists groups={lists.groups} here={here.href} words={recentWords(t)} />
        </nav>
      </SearchField>
      <div className="flex items-center gap-1 border-t border-border px-2 pt-2 pb-[max(0.5rem,var(--safe-bottom))] max-nav:pb-[max(1.25rem,var(--safe-bottom))]">
        {foot}
      </div>
    </div>
  );
}
