// The workspace view (the Grid mock-up, ADR 0048): one page — header, send box, key figures, stage over the glyph rain and live log — plus the inspector for the selected agent.
import { useMemo, type ReactNode } from "react";
import type { WorkspaceGrid } from "@/client/types";
import type { Copy } from "@/components/copy";
import { useHasInsights } from "@/components/shell/has-insights";
import { INSPECTOR_SHEET } from "@/components/shell/side";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Inspector, type InspectorActions, type OwnAgent } from "./Inspector";
import { useWorkspace, type WorkspaceState } from "./workspace-state";
import { graphCopy, KeyFigures, LogPanel, Stage, ViewHeader, type GridCopy } from "./WorkspaceParts";

export type { GridCopy, OwnAgent };

/** What the overview page hands the view: the server's read, the person's own agents, the stations online, the send box and the actions. */
export type WorkspaceViewProps = {
  initial: WorkspaceGrid;
  t: GridCopy;
  insights: Copy["insights"];
  own: OwnAgent[];
  stations: { online: number; total: number };
  actions: InspectorActions;
  activityMinutes: number;
  /** How long an agent counts as live after its last call (the legend says it). */
  idleMinutes: number;
  /** The send box, drawn right under the header. */
  box: ReactNode;
};

/** One workspace as the Grid shows it, live. */
export function WorkspaceView(props: WorkspaceViewProps) {
  const { initial, t } = props;
  const v = useWorkspace(initial);
  const hasInsights = useHasInsights();
  const { grid, selected, select, incoming, reduce } = v;
  const drawn = { agents: grid.agents, wires: grid.wires, selected, onSelect: select, incoming, reduce, workspace: grid.workspace.name, t: graphCopy(t) };
  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] wide:grid-cols-[minmax(0,1fr)_320px]">
      <main className="flex h-full min-h-0 flex-col overflow-auto bg-card pb-(--safe-bottom)">
        <ViewHeader
          id={grid.workspace.id}
          name={grid.workspace.name}
          rain={v.reduce ? null : v.rain}
          onRain={v.toggleRain}
          onDetails={() => v.setDrawer(true)}
          t={t}
        />
        <div className="mx-5 mt-3.5 max-nav:mx-3">{props.box}</div>
        <KeyFigures grid={grid} liveCount={v.liveCount} agentCount={v.agentCount} stations={props.stations} t={t} />
        <Stage graph={grid.agents.length ? drawn : null} rain={v.rain && !reduce} idleMinutes={props.idleMinutes} t={t} />
        <LogPanel
          rows={v.rows}
          fresh={v.fresh}
          reduce={reduce}
          lastDay={grid.lastDay}
          live={v.live}
          paused={v.paused}
          onPause={v.togglePause}
          workspaceId={grid.workspace.id}
          insights={props.insights}
          hasInsights={hasInsights}
          t={t}
        />
      </main>
      <InspectorColumn v={v} {...props} />
    </div>
  );
}

/** The inspector for the selected agent: the right column from 1180px, a drawer below. */
function InspectorColumn({ v, own, actions, activityMinutes, t }: WorkspaceViewProps & { v: WorkspaceState }) {
  const ownBy = useMemo(() => new Map(own.map(o => [o.id, o])), [own]);
  const { grid } = v;
  const chosen = grid.agents.find(a => a.id === v.selected) ?? null;
  const ws = { workspace: grid.workspace.name, workspaceId: grid.workspace.id, org: grid.workspace.org };
  const inspector = (
    <Inspector agent={chosen} {...ws} own={chosen ? (ownBy.get(chosen.id) ?? null) : null} actions={actions} activityMinutes={activityMinutes} t={t} />
  );
  return (
    <>
      <aside
        aria-label={t.detailsTitle}
        className="hidden min-h-0 overflow-auto border-l border-border bg-card p-4 pb-[calc(1rem+var(--safe-bottom))] wide:block"
      >
        {inspector}
      </aside>
      <Sheet open={v.drawer} onOpenChange={v.setDrawer}>
        <SheetContent side="right" closeLabel={t.close} className={INSPECTOR_SHEET}>
          <SheetTitle className="sr-only">{t.detailsTitle}</SheetTitle>
          {inspector}
        </SheetContent>
      </Sheet>
    </>
  );
}
