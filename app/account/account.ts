// The person's sign-in account for the kit's cards (#314, #316): read from the hub, and what the cards do (make and revoke API tokens,
// end a connection, keep the time zone) through its account operations, the account read again after each.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AccountActions, AccountData, AccountProblem } from "next-app-kit/account";
import type { Me } from "@/client/types";
import { call, type Answer } from "@/client/hub";

/** A refusal as the kit's cards take it. */
const problemOf = (r: Answer<unknown>): AccountProblem | null => {
  if (r.ok) {
    return null;
  }
  return r.status === 401 ? "signed_out" : "failed";
};

/** The kit's account from the hub's: other sessions instead of all of them. */
export async function readAccount(): Promise<AccountData | null> {
  const r = await call("readMyAccount");
  if (!r.ok) {
    return null;
  }
  const { sessions, ...rest } = r.value;
  return { ...rest, otherSessions: Math.max(0, sessions - 1) } as AccountData;
}

/** What the cards do, each reading the account again after it (`refresh`). */
export function accountActions(refresh: () => Promise<void>): AccountActions {
  return {
    createToken: async input => {
      if (!input.name?.trim()) {
        return { problem: "name_missing" };
      }
      const r = await call("createApiToken", { body: { name: input.name, scope: input.scope, expiresInDays: input.expiresInDays } });
      await refresh();
      return r.ok ? { token: r.value.token } : { problem: problemOf(r) ?? "failed" };
    },
    revokeToken: async id => {
      const r = await call("revokeApiToken", { params: { tokenId: id } });
      await refresh();
      return { problem: problemOf(r) };
    },
    endConnection: async id => {
      const r = await call("endConnection", { params: { connectionId: id } });
      await refresh();
      return { problem: problemOf(r) };
    },
    saveTimeZone: async zone => {
      const r = await call("setTimeZone", { body: { timeZone: zone } });
      await refresh();
      return { problem: problemOf(r) };
    },
    refresh,
  };
}

/** The account, null until read (and for someone signed out), and the cards' actions. */
export function useAccount(): { account: AccountData | null; actions: AccountActions } {
  const [account, setAccount] = useState<AccountData | null>(null);
  const refresh = useCallback(async () => setAccount(await readAccount()), []);
  useEffect(() => {
    let live = true;
    void readAccount().then(a => live && setAccount(a));
    return () => {
      live = false;
    };
  }, []);
  const actions = useMemo(() => accountActions(refresh), [refresh]);
  return { account, actions };
}

/** Who you are, as the hub has it: the handle and the agent-tasks setting (Spanwire #477); null when it can't be read. */
export async function readWhoami(): Promise<Me | null> {
  const r = await call("whoami");
  return r.ok ? r.value : null;
}

/**
 * What saving the agent-tasks setting answers: the number the hub then has (null: unlimited), or why it refused. `noUnlimited`: the hub
 * refused unlimited because it doesn't know it yet.
 */
export type SavedTasks = { ok: true; atOnce: number | null } | { ok: false; error: string; noUnlimited?: true };

/** What the card's fields ask to save: null for unlimited, else the number typed; undefined while that is no whole number from 0 to 100. */
export function atOnceToSave(unlimited: boolean, typed: string): number | null | undefined {
  if (unlimited) {
    return null;
  }
  const n = Number(typed);
  return typed !== "" && Number.isInteger(n) && n >= 0 && n <= 100 ? n : undefined;
}

/** Saves how many sessions an agent's task starts at once (Spanwire #477), null for no limit (#587). */
export async function saveAgentTasks(atOnce: number | null): Promise<SavedTasks> {
  // The copied hub spec types atOnce as a number, but null still means no limit; a hub that doesn't know it answers 400 below.
  const r = await call("setAgentTasksAtOnce", { body: { atOnce: atOnce as number } });
  if (r.ok) {
    return { ok: true, atOnce: r.value.agentTasksAtOnce };
  }
  // A hub from before #587 takes only a number and answers null with 400.
  return atOnce === null && r.status === 400 ? { ok: false, error: r.error, noUnlimited: true } : { ok: false, error: r.error };
}

/** What deleting the account answers when it can't: the reason; null before it was tried. */
export type AccountDeleted = { ok: false; error: string } | null;

/** Deletes the person's account once they typed their handle (the form's `handle`), then goes to the sign-in page. */
export async function deleteAccount(_previous: AccountDeleted, form: FormData): Promise<AccountDeleted> {
  const r = await call("deleteAccount", { query: { confirmHandle: String(form.get("handle") ?? "") } });
  if (!r.ok) {
    return { ok: false, error: r.error };
  }
  window.location.assign("/sign-in");
  return null;
}
