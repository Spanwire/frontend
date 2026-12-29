// The Account page's rules card hook (#622): reads the person's rules (again after each change anywhere), and deletes one after the card asked.
import { useCallback, useEffect, useState } from "react";
import { CHANGED } from "@/client/hub";
import type { Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { useToast } from "@/components/shell/Toasts";
import { deleteRule, readRules, type PermissionRule } from "./rules";

/** What the card shows and does: `rules` is undefined until read, null when they couldn't be read. */
export type Rules = {
  rules: PermissionRule[] | null | undefined;
  /** The id of the rule being deleted, if one is. */
  busy: string | null;
  remove: (rule: PermissionRule) => Promise<boolean>;
};

/** The rules, read now and again after every change anywhere; undefined until read, null when they couldn't be. */
function useRead() {
  const [rules, setRules] = useState<PermissionRule[] | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const load = () =>
      void readRules().then(r => {
        if (live) {
          setRules(r.ok ? r.value : null);
        }
      });
    load();
    window.addEventListener(CHANGED, load);
    return () => {
      live = false;
      window.removeEventListener(CHANGED, load);
    };
  }, []);
  return [rules, setRules] as const;
}

/** The rules, and deleting one with a toast for how it went. */
export function useRules(t: Copy["rules"], failed: string): Rules {
  const [rules, setRules] = useRead();
  const [busy, setBusy] = useState<string | null>(null);
  const say = useToast();
  const remove = useCallback(
    async (rule: PermissionRule) => {
      setBusy(rule.id);
      const r = await deleteRule(rule.id);
      setBusy(null);
      if (r.ok) {
        setRules(x => x?.filter(y => y.id !== rule.id));
        say(true, fill(t.deleted, { rule: rule.words }));
      } else {
        say(false, `${failed} ${r.error}`);
      }
      return r.ok;
    },
    [t, failed, say, setRules],
  );
  return { rules, busy, remove };
}
