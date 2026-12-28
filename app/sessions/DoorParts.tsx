// What the pages show about a station's door on this machine, in the stations' table and on the station's own page (#130).
import { localPlatform, type LocalStation } from "@/client/local";
import { fill } from "@/components/fill";
import { Badge } from "@/components/ui/badge";
import type { SessionsCopy } from "./copy";

/** The "On this Mac" badge, in the words of the machine's platform. */
export function OnThisMacBadge({ t }: { t: SessionsCopy }) {
  return (
    <Badge variant="neutral" data-testid="on-this-mac">
      {t.onThisMac[localPlatform() ?? "macos"]}
    </Badge>
  );
}

/** Why a door is shut, and what to do about it. */
export const doorShutText = (d: LocalStation, t: SessionsCopy) => `${fill(t.doorShutWhy, { error: d.error ?? "" })} ${t.doorShutFix}`;
