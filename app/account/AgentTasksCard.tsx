// The account's setting for sessions an agent's task starts (Spanwire #477): how many at once, 0 to 100 or unlimited (#587); 0 switches
// it off, and an agent's task then waits until an agent takes it. What it does is useAccountPage's.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { atOnceToSave } from "./account";
import type { AgentTasks } from "./useAccountPage";

/** The setting's strings, plain. */
export type AgentTasksCopy = { title: string; hint: string; unlimited: string; save: string };

/** How many sessions an agent's task starts at once: the number field, the tick for unlimited and the save button. */
export function AgentTasksCard({ t, agentTasks }: { t: AgentTasksCopy; agentTasks: AgentTasks }) {
  const { atOnce, busy, save } = agentTasks;
  // The fields show what the hub has until the person changes them.
  const [typed, setTyped] = useState<string | null>(null);
  const [ticked, setTicked] = useState<boolean | null>(null);
  const unlimited = ticked ?? atOnce === null;
  const value = typed ?? (typeof atOnce === "number" ? String(atOnce) : "");
  const next = atOnceToSave(unlimited, value);
  const off = busy || atOnce === undefined;
  return (
    <Card data-testid="agent-tasks-card">
      <CardTitle>{t.title}</CardTitle>
      <CardDescription>{t.hint}</CardDescription>
      <form
        className="flex flex-wrap items-baseline gap-3"
        onSubmit={e => {
          e.preventDefault();
          if (next !== undefined) {
            save(next);
          }
        }}
      >
        <Input
          aria-label={t.title}
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          step={1}
          className="w-24"
          value={unlimited ? "" : value}
          disabled={off || unlimited}
          onChange={e => setTyped(e.target.value)}
        />
        <label className="flex items-center gap-2 self-center text-sm">
          <Checkbox checked={unlimited} disabled={off} onCheckedChange={on => setTicked(on === true)} />
          {t.unlimited}
        </label>
        <Button type="submit" variant="outline" disabled={off || next === undefined}>
          {t.save}
        </Button>
      </form>
    </Card>
  );
}
