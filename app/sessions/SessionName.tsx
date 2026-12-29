// A session's name in the Stations list: a link for a driven session, plain with a terminal's icon otherwise.
import Link from "@/components/Link";
import { Icon, ITEM_ICONS } from "@/components/icons";
import { fill } from "@/components/fill";
import type { SessionView } from "@/client/types";
import type { SessionsCopy } from "./copy";

/** A session's name: a driven session's links to its page (#222). */
export function SessionName({ x, t }: { x: SessionView; t: SessionsCopy }) {
  const name = x.label;
  if (x.kind !== "driven") {
    return (
      <span className="flex min-w-0 items-center gap-1.5 font-medium" title={t.inTerminal}>
        <Icon icon={ITEM_ICONS.session} className="self-center! transform-none! text-faint" />
        <span className="truncate">{name}</span>
        <span className="sr-only">{t.inTerminal}</span>
      </span>
    );
  }
  return (
    <Link
      href={`/sessions/${encodeURIComponent(x.stationId)}/${encodeURIComponent(x.sessionId)}`}
      className="block truncate font-medium hover:underline"
      aria-label={fill(t.openSession, { name })}
      data-testid="session-link"
    >
      {name}
    </Link>
  );
}
