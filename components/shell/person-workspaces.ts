// The person's workspaces, asked of the hub (#453): the shared hook the Tasks page, the Insights page and the side bar's
// workspace menu all read, so the list is asked the same way everywhere.
import { useEffect, useState } from "react";
import { call } from "@/client/hub";
import type { Workspace } from "@/client/types";
import { askUntilKnown } from "./has-tasks";

/** The person's workspaces, or null when the hub didn't answer them. */
export const readWorkspaces = (): Promise<Workspace[] | null> => call("listWorkspaces").then(r => (r.ok ? r.value.workspaces : null));

/** The person's workspaces: undefined while asked, null while the hub doesn't answer them (asked again every 10 seconds). */
export function useWorkspaces() {
  const [workspaces, setWorkspaces] = useState<Workspace[] | null | undefined>(undefined);
  useEffect(() => askUntilKnown(readWorkspaces, setWorkspaces), []);
  return workspaces;
}
