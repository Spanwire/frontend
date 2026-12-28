// Names to tick, on the Account page and in a workspace's Settings (Spanwire/web #94): one list of workspaces or repositories.
import type { Copy } from "@/components/copy";
import { Checkbox } from "@/components/ui/checkbox";
import type { GithubPlaces } from "./places";

/** One name with its box. */
function Tick({ name, ticked, busy, onTick }: { name: string; ticked: boolean; busy: boolean; onTick: (on: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm break-all">
      <Checkbox checked={ticked} disabled={busy} onCheckedChange={on => onTick(on === true)} />
      {name}
    </label>
  );
}

type TicksProps = {
  legend: string;
  options: { id: string; name: string }[];
  chosen: string[];
  busy: boolean;
  onChange: (chosen: string[]) => void;
};

/** A list of names to tick. */
export function Ticks({ legend, options, chosen, busy, onChange }: TicksProps) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 font-medium">{legend}</legend>
      <div className="grid max-h-64 gap-2 overflow-y-auto p-1">
        {options.map(({ id, name }) => (
          <Tick key={id} name={name} ticked={chosen.includes(id)} busy={busy} onTick={on => onChange(on ? [...chosen, id] : chosen.filter(x => x !== id))} />
        ))}
      </div>
    </fieldset>
  );
}

type RepositoriesProps = {
  t: Copy["github"];
  legend: string;
  places: Extract<GithubPlaces, { ok: true }>;
  chosen: string[];
  busy: boolean;
  onChange: (r: string[]) => void;
};

/** The repositories to tick, and where to give the App more. */
export function Repositories({ t, legend, places, chosen, busy, onChange }: RepositoriesProps) {
  return (
    <>
      {places.places.length === 0 ? (
        <p className="text-data">{t.noRepositories}</p>
      ) : (
        <Ticks legend={legend} options={places.places.map(p => ({ id: p, name: p }))} chosen={chosen} busy={busy} onChange={onChange} />
      )}
      {places.installUrl && (
        <a className="justify-self-start text-sm underline" href={places.installUrl} target="_blank" rel="noreferrer">
          {t.more}
        </a>
      )}
    </>
  );
}
