// The Insights page's filters, above the list: the words (a FilterField that keeps the other filters), the kind as chips, and the time as
// a select. Choosing one moves the address with insightsHref, so a link, the back button and a reload keep it. The workspace has no second
// choice here (WEB #123): ?workspace= in the address is the one the side bar's menu chose, and every filter keeps it.
import { useRouter } from "@/client/navigation";
import Link from "@/components/Link";
import { FilterField } from "@/components/shell/TableBits";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { insightsHref, type InsightsFilter } from "./filter";
import type { InsightsCopy } from "./insights";

/** The kinds the chips offer, in order, with the one that means everything first. */
const KINDS: (InsightsFilter["kind"] | undefined)[] = [undefined, "message", "task", "entry"];

/** The kinds as chips; the chosen one is underlined too, so it is not told by colour alone. */
function KindChips({ filter, t }: { filter: InsightsFilter; t: InsightsCopy }) {
  return (
    <nav aria-label={t.kindLabel} className="flex min-w-0 flex-wrap gap-2">
      {KINDS.map(kind => (
        <Button
          key={kind ?? "all"}
          asChild
          size="sm"
          variant={filter.kind === kind ? "secondary" : "ghost"}
          className="aria-[current]:font-semibold aria-[current]:underline aria-[current]:underline-offset-4"
        >
          <Link href={insightsHref({ ...filter, kind })} aria-current={filter.kind === kind ? "true" : undefined}>
            {kind ? t.kindChips[kind] : t.allKinds}
          </Link>
        </Button>
      ))}
    </nav>
  );
}

/** The filters above the Insights list, for the filter in the address; the workspace is not chosen here (WEB #123), only kept. */
export function InsightsFilters({ filter, t }: { filter: InsightsFilter; t: InsightsCopy }) {
  const router = useRouter();
  const keep: Record<string, string> = {};
  if (filter.kind) {
    keep.kind = filter.kind;
  }
  if (filter.workspace) {
    keep.workspace = filter.workspace;
  }
  if (filter.span) {
    keep.span = filter.span;
  }
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex min-w-0 flex-wrap items-baseline gap-2">
        <FilterField
          key={filter.q}
          value={filter.q}
          label={t.searchLabel}
          placeholder={t.searchPlaceholder}
          clear={t.clearSearch}
          clearHref={insightsHref({ ...filter, q: "" })}
          keep={keep}
        />
        <KindChips filter={filter} t={t} />
      </div>
      <div className="flex min-w-0 flex-wrap items-end gap-3">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="insights-span">{t.span}</Label>
          <NativeSelect
            id="insights-span"
            wrapperClassName="w-48 max-w-full"
            value={filter.span ?? ""}
            onChange={e => router.push(insightsHref({ ...filter, span: (e.target.value || undefined) as InsightsFilter["span"] }))}
          >
            <NativeSelectOption value="">{t.anyTime}</NativeSelectOption>
            <NativeSelectOption value="night">{t.lastNight}</NativeSelectOption>
            <NativeSelectOption value="day">{t.last24Hours}</NativeSelectOption>
            <NativeSelectOption value="week">{t.last7Days}</NativeSelectOption>
          </NativeSelect>
        </div>
      </div>
    </div>
  );
}
