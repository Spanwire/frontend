// A form whose success removes it, or its row, can't show its own note: it says it as a toast, which stays (web#147).
import type { FormAction } from "@/components/ActionForm";
import { useToast } from "@/components/shell/Toasts";

/** `action`, saying its note with `say` instead of leaving it to the form. */
export const toasted =
  (action: FormAction, say: (ok: boolean, text: string) => void): FormAction =>
  async (previous, form) => {
    const r = await action(previous, form);
    if (r?.ok && r.note) {
      say(true, r.note);
      return { ok: true };
    }
    return r;
  };

/** `toasted` with the shell's toasts; only for components inside the shell, where they are. */
export function useToasted(action: FormAction): FormAction {
  const say = useToast();
  return toasted(action, say);
}
