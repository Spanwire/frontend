// A station picker's options, a machine's stations under its name (Spanwire #484). An option keeps its whole name: a closed picker shows only that.
import { NativeSelectOption } from "@/components/ui/native-select";
import { groupByMachine } from "./station-groups";

/** One station to pick. */
export type StationOption = { value: string; label: string; machine: string | null; disabled?: boolean };

const optionOf = (o: StationOption) => (
  <NativeSelectOption key={o.value} value={o.value} disabled={o.disabled}>
    {o.label}
  </NativeSelectOption>
);

/** The options in their order; a machine with several stations is a group, one with a single station stays a plain option. */
export function StationOptions({ options }: { options: StationOption[] }) {
  return groupByMachine(options, o => o.machine).map(row =>
    row.kind === "station" ? (
      optionOf(row.item)
    ) : (
      <optgroup key={`machine ${row.machine}`} label={row.machine}>
        {row.items.map(optionOf)}
      </optgroup>
    ),
  );
}
