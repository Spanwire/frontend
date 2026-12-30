// The sessions of one of this machine's stations (#130), read only from its door, on that station's page: a driven one opens on its local
// page, any other can continue in Spanwire (#366). Nothing of them goes to the hub.
import type { DoorSession, LocalStation } from "@/client/local";
import Link from "@/components/Link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SessionsCopy } from "./copy";
import { localPageOf } from "./local-start";
import { localRowId, needsYou } from "./local-take-over";
import { LocalTakeOver } from "./LocalTakeOver";
import { LINKED } from "./session-text";

const STATES = ["needs_you", "working", "unsaved", "pr_open", "done", "stopped"] as const;

/** What a session's state is called; unknown for one the UI doesn't know yet. */
function stateText(x: DoorSession, t: SessionsCopy): string {
  const state = STATES.find(s => s === (x.status === "stopped" ? "stopped" : x.state)) ?? "unknown";
  return t[`state_${state}`];
}

/** One session of this machine's station: its name (a driven one's to its local page), its state, Continue in Spanwire. */
function LocalRow({ door, x, t }: { door: LocalStation; x: DoorSession; t: SessionsCopy }) {
  return (
    <TableRow id={localRowId(door.name, x.sessionId)} data-testid="local-session" className={LINKED}>
      <TableCell className="font-medium">
        {x.kind === "driven" ? (
          <Link href={localPageOf(door.name, x.sessionId)} className="underline">
            {x.name || x.shortId}
          </Link>
        ) : (
          x.name || x.shortId
        )}
      </TableCell>
      <TableCell>{stateText(x, t)}</TableCell>
      <TableCell className="text-right">
        <LocalTakeOver door={door} x={x} t={t} />
      </TableCell>
    </TableRow>
  );
}

/** The sessions of this machine's stations in the order the person needs them: those that need the person first, the door's order else. */
export function orderedSessions(stations: LocalStation[]): { door: LocalStation; x: DoorSession }[] {
  return stations.flatMap(door => door.sessions.map(x => ({ door, x }))).sort((a, b) => Number(needsYou(b.x)) - Number(needsYou(a.x)));
}

/**
 * The sessions of this machine's station on its page (#130): a driven one opens on its local page, any other can continue in Spanwire
 * (#366). Each row has an id the side bar's Needs you links to.
 */
export function LocalSessions({ stations, t }: { stations: LocalStation[]; t: SessionsCopy }) {
  const rows = orderedSessions(stations);
  if (!rows.length) {
    return null;
  }
  return (
    <Table aria-label={t.localSessions}>
      <TableHeader>
        <TableRow>
          <TableHead>{t.colSession}</TableHead>
          <TableHead>{t.colState}</TableHead>
          <TableHead>
            <span className="sr-only">{t.colActions}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ door, x }) => (
          <LocalRow key={`${door.name}/${x.sessionId}`} door={door} x={x} t={t} />
        ))}
      </TableBody>
    </Table>
  );
}
