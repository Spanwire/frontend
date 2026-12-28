import { IDLE_MINUTES } from "@/client/agent-order";
import type { Language } from "@/client/language";
import { copyFor } from "@/components/copy";
import { WorkspaceView } from "@/components/grid/WorkspaceView";
import { NAV_ICONS } from "@/components/icons";
import { Page } from "@/components/shell/AppShell";
import { NoWorkspaceCard } from "@/components/shell/NoWorkspaceCard";
import { AppShell } from "@/components/shell/Shell";
import { useHasInsights } from "@/components/shell/has-insights";
import { useHasTasks } from "@/components/shell/has-tasks";
import { WorkspaceInsights } from "./insights/WorkspaceInsights";
import { ACTIVITY_MINUTES, useOverview } from "./overview";
import { SendBox } from "./tasks/SendBox";
import { postInto, useSendOptions } from "./tasks/send";
import { WorkspaceTasks } from "./tasks/WorkspaceTasks";

/**
 * The overview (ADR 0048): one workspace as the Grid shows it, the one in ?workspace= or the person's first. Its key figures, the wire
 * graph and the message log stay live through /api/live/workspace; the inspector shows the selected agent. Where the hub has tasks, its
 * tasks are a view of their own (#459).
 */
export function OverviewView({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  const o = useOverview(t);
  const hasTasks = useHasTasks();
  const hasInsights = useHasInsights();
  const send = useSendOptions();
  if (o.state === "reading") {
    return (
      <AppShell lang={lang} place={{ nav: "overview", here: t.nav.overview }}>
        {null}
      </AppShell>
    );
  }
  if (o.state === "none") {
    return (
      <AppShell lang={lang} place={{ nav: "overview", here: t.nav.overview }}>
        <Page title={t.nav.workspaces} icon={NAV_ICONS.workspaces} area>
          <NoWorkspaceCard t={t} />
        </Page>
      </AppShell>
    );
  }
  const { chosen, shown, actions } = o;
  const tasks = hasTasks ? { label: t.tasks.title, view: <WorkspaceTasks workspace={chosen} t={t.tasks} /> } : undefined;
  const insights = hasInsights
    ? { label: t.insights.title, view: <WorkspaceInsights workspace={chosen.id} t={t.insights} states={t.tasks.states} /> }
    : undefined;
  return (
    <AppShell lang={lang} place={{ nav: "overview", org: { name: chosen.org, href: "/organizations" }, here: chosen.name, workspaceId: chosen.id }}>
      <div className="flex h-full min-h-0 flex-col">
        <div className="shrink-0 p-3">
          <SendBox t={t.tasks} post={postInto(chosen)} stations={send.stations} agents={send.agents} workspace={chosen} disabled={false} />
        </div>
        <div className="min-h-0 flex-1">
          <WorkspaceView
            key={chosen.id}
            {...shown}
            t={t.grid}
            actions={actions}
            activityMinutes={ACTIVITY_MINUTES}
            idleMinutes={IDLE_MINUTES}
            tasks={tasks}
            insights={insights}
          />
        </div>
      </div>
    </AppShell>
  );
}
