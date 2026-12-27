// A workspace's newest five things on the workspace's own page (#103): the Insights page's rows, fixed to that workspace, with a
// link to the Insights page, which shows every workspace. The hook asks only when the tab is opened, as radix mounts no closed tab.
import { useDates } from "next-app-kit-ui";
import type { Insight } from "@/client/types";
import type { Copy } from "@/components/copy";
import Link from "@/components/Link";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { insightsHref } from "./filter";
import { useWorkspaceInsights, type InsightsCopy } from "./insights";
import { InsightRow } from "./InsightsView";

type WorkspaceInsightsBodyProps = {
  workspace: string;
  t: InsightsCopy;
  states: Copy["tasks"]["states"];
  when: (at: string) => string;
  status: "loading" | "ready" | "unreachable" | "noWorkspace";
  items: Insight[];
  retry: () => void;
};

/** The five newest things of one workspace, or why they are not there yet, with the link to the Insights page kept. */
export function WorkspaceInsightsBody({ workspace, t, states, when, status, items, retry }: WorkspaceInsightsBodyProps) {
  const href = insightsHref({ q: "", workspace });
  if (status === "loading") {
    return <output className="text-sm text-muted-foreground">{t.loading}</output>;
  }
  if (status === "unreachable") {
    return (
      <div className="grid gap-2">
        <p role="alert" className="text-sm text-muted-foreground">
          {t.unreachable}
        </p>
        <Button onClick={retry} className="w-fit">
          {t.retry}
        </Button>
      </div>
    );
  }
  if (status === "noWorkspace") {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        {t.noWorkspace}
      </p>
    );
  }
  return (
    <div className="grid gap-4">
      {items.length ? (
        <ul className="grid min-w-0 gap-2">
          {items.map(item => (
            <InsightRow key={`${item.kind}-${item.id}`} item={item} t={t} states={states} when={when} href={insightsHref({ q: "", workspace }, item.id)} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t.emptyWorkspace}</p>
      )}
      <Link href={href} className="flex w-fit items-baseline gap-1 text-sm text-primary underline-offset-4 hover:underline">
        <Icon icon={ACTION_ICONS.to} />
        {t.openInInsights}
      </Link>
    </div>
  );
}

/** One workspace's Insights tab: its five newest things, asked when the tab is opened, with the time's date as well as its clock. */
export function WorkspaceInsights({ workspace, t, states }: { workspace: string; t: InsightsCopy; states: Copy["tasks"]["states"] }) {
  const s = useWorkspaceInsights(workspace);
  const when = useDates("short");
  return <WorkspaceInsightsBody workspace={workspace} t={t} states={states} when={when} status={s.status} items={s.items} retry={() => void s.retry()} />;
}
