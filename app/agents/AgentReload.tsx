// Reloading an agent's session from the agent's page (web#128): a session gets the tools a new right adds only once it is reloaded.
import { ActionForm, type FormAction } from "@/components/ActionForm";
import type { Copy } from "@/components/copy";
import type { SessionView } from "@/client/types";
import { isBusy } from "../sessions/session-text";

type Props = { x: SessionView | undefined; action: FormAction; t: Copy };

/** The reload button, asked twice; a line instead while the session is busy, when the hub refuses it. Nothing for a session that can't be reloaded from here. */
export function AgentReload({ x, action, t }: Props) {
  const p = t.agentsPage;
  if (!x || x.kind !== "driven" || !x.stationOnline || x.stopped) {
    return null;
  }
  if (isBusy(x)) {
    return <p className="text-data text-muted-foreground">{p.reloadBusy}</p>;
  }
  return (
    <ActionForm action={action} submit={p.reload} icon="rotate" confirm={p.reloadConfirm} failed={t.failed} cancel={p.cancel}>
      <input type="hidden" name="session" value={x.sessionId} />
      <input type="hidden" name="station" value={x.stationId} />
      <input type="hidden" name="done" value={p.reloaded} />
    </ActionForm>
  );
}
