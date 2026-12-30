// In Spanwire's app, whether the pages it bundles are the ones the hub's web UI serves (Spanwire/spanwire#694): their version.json
// against the deployed one, asked through the app, at the start, now and then, and when the app comes back to the front.
import { useEffect, useState } from "react";
import { nativeHub, request } from "@/client/hub";
import { isVersion, OWN_VERSION, type Version } from "@/client/version";

/** How often the deployed version is asked again while the app runs. */
export const ASK_EVERY = 5 * 60_000;

/** A difference: whether the app is older or newer than the deployed web UI, and which two commits differ. */
export type Mismatch = { app: "behind" | "ahead"; pair: string };

/** How `own` differs from `deployed`, by when each was committed; null for the same commit. */
export function mismatch(own: Version, deployed: Version): Mismatch | null {
  if (own.commit === deployed.commit) {
    return null;
  }
  const app = Date.parse(own.committedAt) > Date.parse(deployed.committedAt) ? "ahead" : "behind";
  return { app, pair: `${own.commit} ${deployed.commit}` };
}

/** The hub's /version.json through the app; null when there is none, the hub is away or the app can't ask for it. */
async function deployedVersion(): Promise<Version | null> {
  try {
    const reply = await request("GET", "/version.json");
    return reply.status === 200 && isVersion(reply.body) ? reply.body : null;
  } catch {
    return null;
  }
}

/** Tells `tell` how `own` differs from what is deployed, until the returned function is called. Only in the app. */
export function watchVersion(own: Version | null, tell: (found: Mismatch | null) => void): () => void {
  if (!own || !nativeHub()) {
    return () => undefined;
  }
  let ended = false;
  const ask = async () => {
    const deployed = await deployedVersion();
    if (!ended) {
      tell(deployed && mismatch(own, deployed));
    }
  };
  const shown = () => {
    if (document.visibilityState === "visible") {
      void ask();
    }
  };
  void ask();
  const timer = setInterval(() => void ask(), ASK_EVERY);
  document.addEventListener("visibilitychange", shown);
  return () => {
    ended = true;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", shown);
  };
}

/** The mismatch to show and how to close it; one closed stays closed until either side changes. */
export function useVersionNotice(): { found: Mismatch | null; close: () => void } {
  const [found, setFound] = useState<Mismatch | null>(null);
  const [closed, setClosed] = useState("");
  useEffect(() => watchVersion(OWN_VERSION, setFound), []);
  return { found: found?.pair === closed ? null : found, close: () => setClosed(found?.pair ?? "") };
}
