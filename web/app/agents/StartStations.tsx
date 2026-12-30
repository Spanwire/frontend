// Which stations an agent may start sessions on, under its start switch (Spanwire #527): all of them, also ones added later, or the ones
// checked. The hub refuses an empty list, so the only checked station can't be unchecked.
import type { SetAgentGrantsBody } from "@/client/hub-types";
import type { AgentGrants as Grants } from "@/client/types";
import type { Copy } from "@/components/copy";
import { allStationsBody, oneStationBody, useStations, type Station } from "./grants";

type Change = (change: SetAgentGrantsBody) => void;
type Words = Copy["agentGrants"];
type Send = (body: SetAgentGrantsBody | null) => void;

/** "All stations": checked while the list is null. Unchecking sends the stations as they are, so it needs them: disabled without. */
function AllBox({ all, stations, send, t }: { all: boolean; stations: Station[] | undefined; send: Send; t: Words }) {
  return (
    <label className="flex items-center gap-2 text-data">
      <input
        type="checkbox"
        name="grant-start-all-stations"
        checked={all}
        disabled={all && !stations?.length}
        onChange={e => send(allStationsBody(e.target.checked, stations ?? []))}
      />
      {t.allStations}
    </label>
  );
}

/** One station, checked when the agent's list has it; the only checked one is disabled, as the hub refuses an empty list. */
function StationBox({ station, listed, send }: { station: Station; listed: Station[]; send: Send }) {
  const on = listed.some(x => x.id === station.id);
  return (
    <label className="flex items-center gap-2 text-data">
      <input
        type="checkbox"
        name="grant-start-station"
        value={station.id}
        checked={on}
        disabled={on && listed.length === 1}
        onChange={e => send(oneStationBody(listed, station.id, e.target.checked))}
      />
      {station.name}
    </label>
  );
}

/** The boxes: "all stations", then one per station of the person's, with the empty list's sentence above them when none is left. */
export function StationBoxes({ grants, stations, change, t }: { grants: Grants; stations: Station[] | undefined; change: Change; t: Words }) {
  const all = grants.startStations === null;
  const listed = grants.startStations ?? [];
  const send: Send = body => {
    if (body) {
      change(body);
    }
  };
  return (
    <fieldset className="grid gap-1 pt-1 pl-6">
      <legend className="text-data">{t.whichStations}</legend>
      <AllBox all={all} stations={stations} send={send} t={t} />
      {!all && listed.length === 0 && <p className="text-data">{t.noStationLeft}</p>}
      {!all && stations?.map(s => <StationBox key={s.id} station={s} listed={listed} send={send} />)}
      <p className="text-data text-muted-foreground">{t.tasksNote}</p>
    </fieldset>
  );
}

/** Under the start switch, while it is on: reads the person's stations when it shows. */
export function StartStations({ grants, change, t }: { grants: Grants; change: Change; t: Words }) {
  const stations = useStations();
  return <StationBoxes grants={grants} stations={stations} change={change} t={t} />;
}
