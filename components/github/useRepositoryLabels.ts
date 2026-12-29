// The hook of the labels that start work (Spanwire/web #96): reads the rules on mount and after every change, and saves or removes one.
// It runs inside the page's shell, whose toasts it uses.
import { useCallback, useEffect, useRef, useState } from "react";
import { CHANGED } from "@/client/hub";
import type { Copy } from "@/components/copy";
import { useToast } from "@/components/shell/Toasts";
import { failureText } from "./github";
import { readLabels, removeLabel, saveLabel, type LabelsDone } from "./labels";

/** What the labels part shows and does; `result` is null while the first read is out, then the rules or the refusal. */
export type RepositoryLabelsState = {
  result: LabelsDone | null;
  busy: boolean;
  /** Sets the label of a place; a blank label takes the default one. */
  save: (place: string, label: string) => void;
  /** Ends the label of a place. */
  remove: (place: string) => void;
  /** Reads the rules again. */
  retry: () => void;
};

/** What the labels part shows and does, reading for itself. */
export function useRepositoryLabels(t: Copy): RepositoryLabelsState {
  const [result, setResult] = useState<LabelsDone | null>(null);
  const [busy, setBusy] = useState(false);
  const newest = useRef(0);
  const say = useToast();
  const load = useCallback(async () => {
    const asked = ++newest.current;
    const r = await readLabels();
    if (asked === newest.current) {
      setResult(r);
    }
  }, []);
  useEffect(() => {
    const again = () => void load();
    again();
    window.addEventListener(CHANGED, again);
    return () => window.removeEventListener(CHANGED, again);
  }, [load]);
  const retry = useCallback(() => {
    setResult(null);
    void load();
  }, [load]);
  const write = useCallback(
    (change: Promise<LabelsDone>, done: string) => {
      setBusy(true);
      void change.then(r => {
        setBusy(false);
        if (r.ok) {
          setResult(r);
        }
        say(r.ok, r.ok ? done : `${t.failed} ${failureText(t, r)}`);
      });
    },
    [say, t],
  );
  const save = useCallback((place: string, label: string) => write(saveLabel(place, label), t.github.labels.saved), [write, t]);
  const remove = useCallback((place: string) => write(removeLabel(place), t.github.labels.removed), [write, t]);
  return { result, busy, save, remove, retry };
}
