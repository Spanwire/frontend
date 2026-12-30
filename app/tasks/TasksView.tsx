import { useDates } from "next-app-kit-ui";
import Link from "@/components/Link";
import type { Language } from "@/client/language";
import type { SessionView, Task } from "@/client/types";
import { copyFor, type Copy } from "@/components/copy";
import { AddFromGithub } from "@/components/github/AddFromGithub";
import { NAV_ICONS } from "@/components/icons";
import { Page } from "@/components/shell/AppShell";
import { AppShell } from "@/components/shell/Shell";
import { GROUPS, grouped, siblingsOf, type Group, type TasksCopy } from "./board";
import { SendBox } from "./SendBox";
import { finishFor } from "./actions";
import { mayFinish, useWho, type Who } from "./who";
import { TaskCard } from "./TaskCard";
import { useTasks, type WorkspaceTasks } from "./tasks";

type ColumnProps = {
  group: Group;
  tasks: Task[];
  allTasks: Task[];
  sessions: SessionView[];
  who: Who | null;
  t: TasksCopy;
  when: (at: string) => string;
  nameWorkspace: boolean;
};

/** One group of the board as a list; empty, it says so. */
function Column({ group, tasks, allTasks, sessions, who, t, when, nameWorkspace }: ColumnProps) {
  const h = `tasks-${group}`;
  return (
    <section aria-labelledby={h} className="grid content-start gap-2" data-testid={`group-${group}`}>
      <h2 id={h} className="flex items-baseline gap-2 text-[0.9375rem] font-semibold">
        {t.groups[group]}
        <span className="rounded-full bg-muted px-2 text-label font-medium text-muted-foreground tabular-nums">{tasks.length}</span>
      </h2>
      {tasks.length ? (
        <ul className="grid gap-2">
          {tasks.map(x => (
            <TaskCard
              key={x.id}
              task={x}
              sessions={sessions}
              finish={mayFinish(x, who) ? finishFor(t) : undefined}
              t={t}
              when={when}
              nameWorkspace={nameWorkspace}
              siblings={siblingsOf(x, allTasks).length}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t.emptyGroup[group]}</p>
      )}
    </section>
  );
}

/** The board: Waiting, In progress and Finished side by side, stacked on a phone. */
function Board({ tasks, more, sessions, t, nameWorkspace }: { tasks: Task[]; more: boolean; sessions: SessionView[]; t: TasksCopy; nameWorkspace: boolean }) {
  const when = useDates("short");
  const who = useWho();
  const g = grouped(tasks);
  if (!tasks.length) {
    return <p className="text-sm text-muted-foreground">{t.emptyBoard}</p>;
  }
  return (
    <div className="grid gap-3">
      <section aria-label={t.board} className="grid items-start gap-5 md:grid-cols-3">
        {GROUPS.map(group => (
          <Column key={group} group={group} tasks={g[group]} allTasks={tasks} sessions={sessions} who={who} t={t} when={when} nameWorkspace={nameWorkspace} />
        ))}
      </section>
      {more && <p className="text-xs text-muted-foreground">{t.more}</p>}
    </div>
  );
}

/** A short message in place of the board, for a state the person can't act on here. */
function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** Why there is no board yet: tasks unknown or unreachable, no workspace, or still connecting; null once it can be shown. */
export function NoBoard({ s, t }: { s: Pick<ReturnType<typeof useTasks>, "available" | "workspaces">; t: TasksCopy }) {
  if (s.available === false) {
    return <Note>{t.unavailable}</Note>;
  }
  if (s.available === null || s.workspaces === null) {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        {t.unreachable}
      </p>
    );
  }
  if (s.workspaces?.length === 0) {
    return (
      <Note>
        {t.noWorkspace}{" "}
        <Link href="/workspaces" className="font-medium text-primary underline-offset-4 hover:underline">
          {t.makeWorkspace}
        </Link>
      </Note>
    );
  }
  return null;
}

/** The board itself, or that it is still connecting. */
function BoardOrConnecting({ s, t, nameWorkspace }: { s: WorkspaceTasks; t: TasksCopy; nameWorkspace?: boolean }) {
  return s.board ? (
    <Board tasks={s.board.tasks} more={s.board.more} sessions={s.sessions} t={t} nameWorkspace={nameWorkspace === true} />
  ) : (
    <output className="text-sm text-muted-foreground">{t.connecting}</output>
  );
}

/** One board's view: the send box, a lost connection, and the three groups; the Tasks page and the workspace's page show it, and only the
 * board of every workspace names each card's workspace and asks the box for the workspace (WEB #123). */
export function WorkspaceBoard({
  s,
  disabled,
  t,
  copy,
  nameWorkspace,
  workspace,
  workspaces,
}: {
  s: WorkspaceTasks;
  disabled: boolean;
  t: TasksCopy;
  copy: Copy;
  nameWorkspace?: boolean;
  /** The workspace the box sends into, where the board is fixed to one; absent on the board of every workspace, which asks instead. */
  workspace?: { id: string; name: string };
  workspaces?: { id: string; name: string }[];
}) {
  return (
    <>
      <SendBox t={t} post={s.add} stations={s.stations} agents={s.agents} workspace={workspace} workspaces={workspaces} disabled={disabled} />
      {workspace && <AddFromGithub key={workspace.id} copy={copy} workspace={workspace.id} />}
      {s.lost && (
        <p role="alert" className="rounded-2xl border border-border bg-card p-4 text-sm">
          {t.lost}
        </p>
      )}
      <BoardOrConnecting s={s} t={t} nameWorkspace={nameWorkspace} />
    </>
  );
}

/** The page under the shell, where the toasts are. */
function TasksBody({ t, copy }: { t: TasksCopy; copy: Copy }) {
  const s = useTasks();
  const none = NoBoard({ s, t });
  if (none) {
    return none;
  }
  // WEB #123: no second workspace choice here — the board follows the chosen workspace (the side bar's menu, or the address), and with no
  // choice it shows every workspace, each card naming its own and the send box asking for the workspace first.
  const all = s.workspace === null;
  return (
    <WorkspaceBoard
      s={s}
      disabled={false}
      t={t}
      copy={copy}
      nameWorkspace={all}
      workspace={all ? undefined : (s.workspace ?? undefined)}
      workspaces={all ? (s.workspaces ?? []) : undefined}
    />
  );
}

/**
 * The task board (#453, Spanwire ADR 0090): say what should be done, and see each task wait, be worked on and finish, live. Made for
 * someone who never opens a terminal (Spanwire's values): the send box first (#124), the rest folded away. What it shows is useTasks'
 * (WEB #123): the board of the chosen workspace, or of every workspace with no choice — each card then names its workspace, and the box
 * asks for it.
 */
export function TasksView({ lang }: { lang: Language }) {
  const copy = copyFor(lang);
  const t = copy.tasks;
  return (
    <AppShell lang={lang} place={{ nav: "tasks", here: t.title }}>
      <Page title={t.title} icon={NAV_ICONS.tasks} intro={t.intro} area>
        <TasksBody t={t} copy={copy} />
      </Page>
    </AppShell>
  );
}
