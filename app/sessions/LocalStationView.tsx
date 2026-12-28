// The page of one of this machine's stations (#130): its sessions read over its door, and Start session over that door. Nothing of it goes
// to the hub; in a browser there is no way to a door, and the page is not there.
import { useState } from "react";
import type { Language } from "@/client/language";
import { localPlatform, useLocalStations, type LocalStation } from "@/client/local";
import { notFound } from "@/client/navigation";
import { copyFor } from "@/components/copy";
import { fill } from "@/components/fill";
import Link from "@/components/Link";
import { ACTION_ICONS, Icon, NAV_ICONS } from "@/components/icons";
import { PageHeader } from "@/components/shell/PageHeader";
import { AppShell } from "@/components/shell/Shell";
import { useToast } from "@/components/shell/Toasts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MAX_TEXT } from "../messages/messages";
import type { SessionsCopy } from "./copy";
import { Dialog, type Say } from "./SessionDialogs";
import { joinStations, localKey, startsOverDoor } from "./joined-stations";
import { LocalSessions } from "./LocalSessions";
import { useLinkedRow } from "./SessionsView";
import { StartForm } from "./StartForm";

/** Start session on the station: the start form over its door, in a dialog, closed once it has started. */
function StartHere({ door, startable, t, say }: { door: LocalStation; startable: boolean; t: SessionsCopy; say: Say }) {
  const [open, setOpen] = useState(false);
  const done: Say = (ok, text) => {
    say(ok, text);
    if (ok) {
      setOpen(false);
    }
  };
  return (
    <>
      <Button type="button" size="sm" onClick={() => setOpen(true)} disabled={!startable}>
        <Icon icon={ACTION_ICONS.start} />
        {t.startButton}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} labelledBy="new-h">
        <StartForm
          t={t}
          stations={[]}
          doors={[door]}
          first={localKey(door.name)}
          agents={[]}
          choices={{ workspaces: [], defaults: [] }}
          maxText={MAX_TEXT}
          onDone={done}
          plain
        />
      </Dialog>
    </>
  );
}

/** What the station's page shows for its sessions: a shut door's why and what to do, its sessions, or that there are none. */
function SessionsHere({ door, t }: { door: LocalStation; t: SessionsCopy }) {
  if (door.door === "shut") {
    return (
      <p className="text-sm text-muted-foreground">
        {fill(t.doorShutWhy, { error: door.error ?? "" })} {t.doorShutFix}
      </p>
    );
  }
  if (!door.sessions.length) {
    return <p className="text-sm text-muted-foreground">{t.localSessionsNone}</p>;
  }
  return <LocalSessions stations={[door]} t={t} />;
}

/** The page of a station this machine's doors don't know (in a browser, or one not here): says so, and links back to the Stations page. */
function StationNotHere({ lang, station }: { lang: Language; station: string }) {
  const t = copyFor(lang);
  return (
    <AppShell lang={lang} place={{ nav: "stations", here: station }}>
      <main className="h-full overflow-auto px-5 py-4 max-nav:px-3">
        <p className="text-sm text-muted-foreground">{t.sessions.localStationMissing}</p>
        <Link href="/sessions" className="underline">
          {t.sessions.title}
        </Link>
      </main>
    </AppShell>
  );
}

/**
 * The page of one of this machine's stations (#130): its sessions from its door, Start session over that door, and nothing of the hub. In
 * a browser there is no way to a door, and the page is not there.
 */
export function LocalStationView({ lang, station }: { lang: Language; station: string }) {
  const t = copyFor(lang);
  const say = useToast();
  const stations = useLocalStations();
  const door = stations?.find(s => s.name === station);
  useLinkedRow(door?.sessions.length ?? 0);
  if (!stations) {
    notFound();
  }
  if (!door) {
    return <StationNotHere lang={lang} station={station} />;
  }
  const [joined] = joinStations([], [door]);
  const startable = startsOverDoor(joined);
  return (
    <AppShell lang={lang} place={{ nav: "stations", here: door.name }}>
      <main className="h-full overflow-auto">
        <PageHeader
          title={door.name}
          icon={NAV_ICONS.stations}
          extra={
            <Badge variant="neutral" data-testid="on-this-mac">
              {t.sessions.onThisMac[localPlatform() ?? "macos"]}
            </Badge>
          }
          actions={<StartHere door={door} startable={startable} t={t.sessions} say={say} />}
        />
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 px-5 py-4 max-nav:px-3">
          <SessionsHere door={door} t={t.sessions} />
        </div>
      </main>
    </AppShell>
  );
}
