// The other tasks of a task's issue on its page (#95): each linked to its page with its state, labelled by the first line of its text
// (the issue's title is the same for all of them, so it tells them apart not at all); strangers' text is shown as plain text. When the
// search stopped at the newest tasks (#170), one short line says so — also when none of them was found.
import Link from "@/components/Link";
import type { Task } from "@/client/types";
import { fill } from "@/components/fill";
import { SIBLING_SEARCHED } from "./actions";
import { firstLines, type TasksCopy } from "./board";
import { CARD, H2 } from "./task-styles";

/** The other tasks of this task's issue, and whether only the newest tasks were searched for them; nothing at all when the search was thorough and found none. */
export function Related({ siblings, more, t }: { siblings: Task[]; more: boolean; t: TasksCopy }) {
  if (!siblings.length && !more) {
    return null;
  }
  return (
    <section aria-labelledby="task-related" className={CARD}>
      <h2 id="task-related" className={H2}>
        {t.relatedTasks}
      </h2>
      {siblings.length > 0 && (
        <ul className="grid gap-2">
          {siblings.map(s => (
            <li key={s.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
              <Link href={s.path} className="text-primary underline underline-offset-2">
                {firstLines(s.text, 1)}
              </Link>
              <span className="text-label text-muted-foreground">{t.states[s.state]}</span>
            </li>
          ))}
        </ul>
      )}
      {more && <p className="text-sm text-muted-foreground">{fill(t.relatedSearched, { count: SIBLING_SEARCHED })}</p>}
    </section>
  );
}
