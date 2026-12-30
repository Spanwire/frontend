// The labels that start work, per repository, on the Account page's GitHub card (Spanwire/web #96): a person sets the label of each of
// their repositories, or removes it; the tasks it put on the boards stay. What it does is useRepositoryLabels's.
import { useState } from "react";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { failureText } from "./github";
import type { LabelRule } from "./labels";
import { useRepositoryLabels, type RepositoryLabelsState } from "./useRepositoryLabels";

/** The label a place gets when none is typed: what the hub takes when the label is left out. */
const DEFAULT_LABEL = "ready-for-agent";

/** The longest label the hub takes. */
const MAX_LABEL = 50;

type Words = Copy["github"]["labels"];

type RowProps = {
  copy: Copy;
  place: string;
  rule: LabelRule | undefined;
  busy: boolean;
  onSave: (label: string) => void;
  onRemove: () => void;
};

/** One place: its label in the input to change, or the input and the button that sets one up. */
function Row({ copy, place, rule, busy, onSave, onRemove }: RowProps) {
  const t = copy.github.labels;
  const [typed, setTyped] = useState(rule?.label ?? "");
  return (
    <form
      className="grid gap-2"
      onSubmit={e => {
        e.preventDefault();
        onSave(typed);
      }}
    >
      <label className="grid gap-1 text-sm">
        {fill(t.input, { place })}
        <Input value={typed} maxLength={MAX_LABEL} placeholder={DEFAULT_LABEL} disabled={busy} onChange={e => setTyped(e.target.value)} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="justify-self-start" disabled={busy}>
          {rule ? t.save : t.add}
        </Button>
        {rule && (
          <Button type="button" variant="ghost" disabled={busy} onClick={onRemove}>
            <Icon icon={ACTION_ICONS.close} />
            {t.remove}
          </Button>
        )}
      </div>
      {rule && <p className="text-data">{t.removeHint}</p>}
      {rule && rule.workspaces.length === 0 && <p className="text-data">{t.noWorkspace}</p>}
    </form>
  );
}

/** What stands in place of the rows: that they are read, or that they couldn't be, with a way to read again. */
function Unread({ copy, state, refusal }: { copy: Copy; state: RepositoryLabelsState; refusal: { status: number; error: string } }) {
  return (
    <div className="grid gap-3">
      <output className="text-data">{failureText(copy, refusal)}</output>
      <Button variant="outline" className="justify-self-start" disabled={state.busy} onClick={state.retry}>
        <Icon icon={ACTION_ICONS.refresh} />
        {copy.github.retry}
      </Button>
    </div>
  );
}

type ViewProps = { copy: Copy; places: string[]; state: RepositoryLabelsState };

/** The part for what was read: the warning, then a row per place. Nothing without a place. */
export function RepositoryLabelsView({ copy, places, state }: ViewProps) {
  const t: Words = copy.github.labels;
  const { result, busy, save, remove } = state;
  if (places.length === 0) {
    return null;
  }
  return (
    <div className="grid gap-3">
      <h3 className="font-medium">{t.title}</h3>
      <p className="text-sm">{t.warning}</p>
      {result === null && <output className="text-data">{t.reading}</output>}
      {result !== null && !result.ok && <Unread copy={copy} state={state} refusal={result} />}
      {result?.ok &&
        places.map(place => {
          const rule = result.labels.find(l => l.place === place);
          return (
            <Row
              key={`${place}|${rule?.label ?? ""}`}
              copy={copy}
              place={place}
              rule={rule}
              busy={busy}
              onSave={label => save(place, label)}
              onRemove={() => remove(place)}
            />
          );
        })}
    </div>
  );
}

type Props = { copy: Copy; places: string[] };

/** The labels that start work, reading for itself. */
export function RepositoryLabels({ copy, places }: Props) {
  const state = useRepositoryLabels(copy);
  return <RepositoryLabelsView copy={copy} places={places} state={state} />;
}
