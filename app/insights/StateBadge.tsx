// A task's state on the Insights page, in the task board's look: the same in a row and beside the list.
import { STATE_LOOK } from "@/app/tasks/TaskCard";
import type { Copy } from "@/components/copy";
import { Badge } from "@/components/ui/badge";

/** The badge for a state the task board knows; nothing for any other, or for none. */
export function StateBadge({ state, states }: { state: string | null; states: Copy["tasks"]["states"] }) {
  if (!state || !(state in STATE_LOOK)) {
    return null;
  }
  const known = state as keyof typeof STATE_LOOK;
  return <Badge variant={STATE_LOOK[known]}>{states[known]}</Badge>;
}
