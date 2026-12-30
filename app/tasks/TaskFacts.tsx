// The details of a task's page: workspace, poster, issue, holder, needs and session.
import type { ReactNode } from "react";
import Link from "@/components/Link";
import type { TaskWhole } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { holderLook, issueName, posterName, ranText, type HolderSession, type TasksCopy } from "./board";
import { HolderState } from "./TaskCard";

/** The card style shared by the task page's sections. */
export const CARD = "grid gap-2 rounded-2xl border border-border bg-card p-4";
/** The heading style shared by the task page's sections. */
export const H2 = "text-[0.9375rem] font-semibold";

/** One fact about the task: its name and its value. */
function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-label text-muted-foreground">{name}</dt>
      <dd className="text-sm break-words">{children}</dd>
    </div>
  );
}

/** The holder's session: its link, and whether it is working, needs the person or stopped without a result. */
function SessionFact({ task, session, t }: { task: TaskWhole; session: HolderSession | null; t: TasksCopy }) {
  if (!session) {
    return <>{t.noSession}</>;
  }
  return (
    <span className="flex flex-wrap items-baseline gap-2">
      <Link href={session.href} className="text-primary underline underline-offset-2">
        {t.openSession}
      </Link>
      <HolderState look={holderLook(task, session)} session={session} holder={task.holder?.name ?? ""} t={t} />
    </span>
  );
}

/** Who has it and where, and who finished it in its session's place (#466). */
function Hands({ task, t }: { task: TaskWhole; t: TasksCopy }) {
  return (
    <>
      {task.holder && (
        <Fact name={t.takenBy}>
          {task.holder.name}
          {task.holder.station && ` ${fill(t.onStation, { station: task.holder.station.name })}`}
        </Fact>
      )}
      {task.finished_by && <Fact name={t.finish.by}>{task.finished_by.name}</Fact>}
    </>
  );
}

/** The GitHub issue a task came from, linked on GitHub (#491). */
function IssueFact({ task, t }: { task: TaskWhole; t: TasksCopy }) {
  if (!task.issue) {
    return null;
  }
  return (
    <Fact name={t.issue}>
      <a href={task.issue.url} target="_blank" rel="noreferrer" className="inline-flex items-baseline gap-1 text-primary underline underline-offset-2">
        {`${issueName(task.issue)}: ${task.issue.title}`}
        <Icon icon={ACTION_ICONS.external} />
        <span className="sr-only">{` (${t.issueOpens})`}</span>
      </a>
    </Fact>
  );
}

/** Who posted it and when, which GitHub issue it came from (#491), who has it and where, what it needs, and its session. */
export function Facts({ task, session, t, when }: { task: TaskWhole; session: HolderSession | null; t: TasksCopy; when: (at: string) => string }) {
  const finished = task.state !== "open" && task.state !== "claimed";
  const needs = [task.needs.station?.name, task.needs.coding_agent, task.needs.model, task.needs.os].filter(Boolean).join(" · ");
  const ran = ranText(task, t);
  return (
    <section aria-labelledby="task-details" className={CARD}>
      <h2 id="task-details" className={H2}>
        {t.details}
      </h2>
      <dl className="grid gap-3">
        <Fact name={t.inWorkspace}>{task.workspace.name}</Fact>
        <Fact name={t.posted_at}>
          {task.poster ? `${posterName(task.poster)}, ` : ""}
          <time dateTime={task.created_at}>{when(task.created_at)}</time>
        </Fact>
        <IssueFact task={task} t={t} />
        <Hands task={task} t={t} />
        {ran && <Fact name={t.doneWith}>{ran}</Fact>}
        <Fact name={t.needs}>{needs || t.needsAny}</Fact>
        {(session || !finished) && (
          <Fact name={t.session}>
            <SessionFact task={task} session={session} t={t} />
          </Fact>
        )}
      </dl>
    </section>
  );
}
