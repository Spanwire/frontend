// A workspace's tasks on the workspace's own page (#459): the board of the Tasks page (#453), fixed to that workspace, so the send box
// there names it and needs no workspace picker; a link leads to the Tasks page, which shows every workspace.
import Link from "@/components/Link";
import { ACTION_ICONS, Icon } from "@/components/icons";
import type { TasksCopy } from "./board";
import { useWorkspaceTasks } from "./tasks";
import { WorkspaceBoard } from "./TasksView";

/** The board's address for one workspace. */
export const boardHref = (workspace: string) => `/tasks?workspace=${encodeURIComponent(workspace)}`;

/** One workspace's tasks, live, with the send box fixed to it; shown only where the hub has tasks. */
export function WorkspaceTasks({ workspace, t }: { workspace: { id: string; name: string }; t: TasksCopy }) {
  const s = useWorkspaceTasks(workspace.id, true);
  return (
    <div className="grid gap-4" data-testid="workspace-tasks">
      <WorkspaceBoard s={s} disabled={false} t={t} workspace={workspace} />
      <Link href={boardHref(workspace.id)} className="flex w-fit items-baseline gap-1 text-sm text-primary underline-offset-4 hover:underline">
        <Icon icon={ACTION_ICONS.to} />
        {t.onTasksPage}
      </Link>
    </div>
  );
}
