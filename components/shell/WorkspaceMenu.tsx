// The side bar's workspace choice (WEB #121): a full-width button naming the chosen workspace — or all of them — opening a menu
// of the person's workspaces, each with its unread count, and a way to make a new one. Choosing moves on with hrefFor.
import Link from "@/components/Link";
import { usePathname, useRouter } from "@/client/navigation";
import type { Workspace } from "@/client/types";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { chosenName, hrefFor, rememberChoice } from "./chosen-workspace";
import { SIDE_ROW } from "./side";

/** The workspace's first letter, a square decoration beside its name. */
function Initial({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-[8px] bg-ring text-[13px] font-semibold text-background uppercase">
      {name.slice(0, 1)}
    </span>
  );
}

/** The button that opens the menu: the workspace's initial, its name cut short, and the arrow. */
function WorkspaceButton({ name, label }: { name: string; label: string }) {
  return (
    <DropdownMenuTrigger aria-label={label} className={cn(SIDE_ROW, "w-full")}>
      <Initial name={name} />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <Icon icon={ACTION_ICONS.sortDown} className="self-center! transform-none!" />
    </DropdownMenuTrigger>
  );
}

/** A workspace's menu row: its name cut short, and its unread count in words when any wait. */
function WorkspaceRow({ workspace, t }: { workspace: Workspace; t: Copy }) {
  return (
    <>
      <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
      {workspace.unread > 0 && <span className="ml-auto text-muted-foreground tabular-nums">{t.unreadCount(workspace.unread)}</span>}
    </>
  );
}

/**
 * The workspace choice at the head of the side bar: a button for the chosen workspace (or all workspaces), opening a radio
 * menu of every workspace by name and a way to make a new one. With no workspaces yet the button is the way to make one.
 */
export function WorkspaceMenu({ t, workspaces, chosen }: { t: Copy; workspaces: Workspace[] | null | undefined; chosen: string | null }) {
  const router = useRouter();
  const path = usePathname();
  if (workspaces && workspaces.length === 0) {
    return (
      <Link href="/workspaces?new=workspace" className={cn(SIDE_ROW, "w-full")}>
        {t.shell.newWorkspace}
      </Link>
    );
  }
  const name = chosenName(workspaces, chosen, t.shell.allWorkspaces);
  const choose = (value: string) => {
    const id = value === "all" ? null : value;
    rememberChoice(id);
    router.push(hrefFor(path, id));
  };
  const byName = (workspaces ?? []).slice().sort((a, b) => a.name.localeCompare(b.name));
  return (
    <DropdownMenu>
      <WorkspaceButton name={name} label={fill(t.shell.workspaceMenu, { name })} />
      <DropdownMenuContent align="start" className="min-w-60">
        <DropdownMenuRadioGroup value={chosen ?? "all"} onValueChange={choose}>
          <DropdownMenuRadioItem value="all">{t.shell.allWorkspaces}</DropdownMenuRadioItem>
          {byName.map(w => (
            <DropdownMenuRadioItem key={w.id} value={w.id}>
              <WorkspaceRow workspace={w} t={t} />
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/workspaces?new=workspace">{t.shell.newWorkspace}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
