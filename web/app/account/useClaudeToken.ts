// The person's own Claude token (Spanwire #721): whether the hub has one, and saving or removing it. It is never read back.
import { useCallback, useEffect, useState } from "react";
import { call, type Answer } from "@/client/hub";

/** Whether the hub keeps tokens, and since when it has the person's. */
export type ClaudeTokenState = { available: boolean; since: string | null };

/** Reads the state; null when the hub can't say. */
export async function readClaudeToken(): Promise<ClaudeTokenState | null> {
  const r = await call("readClaudeToken");
  return r.ok ? r.value : null;
}

/** Keeps `token`, or removes the one kept when it is null. */
export function saveClaudeToken(token: string | null): Promise<Answer<ClaudeTokenState>> {
  return token === null ? call("removeClaudeToken") : call("setClaudeToken", { body: { token } });
}

/** The card's state, and what it does: `save` says whether it worked. */
export function useClaudeToken() {
  const [state, setState] = useState<ClaudeTokenState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void readClaudeToken().then(s => live && setState(s));
    return () => {
      live = false;
    };
  }, []);
  const save = useCallback(async (token: string | null) => {
    setBusy(true);
    const r = await saveClaudeToken(token);
    setBusy(false);
    setError(r.ok ? null : r.error);
    if (r.ok) {
      setState(r.value);
    }
    return r.ok;
  }, []);
  return { state, busy, error, save };
}
