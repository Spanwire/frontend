import type { Language } from "@/client/language";
import { copyFor } from "@/components/copy";
import { ACTION_ICONS, Icon, TONE_ICONS } from "@/components/icons";
import { useVersionNotice, type Mismatch } from "./version-notice";

/** The notice itself: which side is newer, and a button that closes it. */
export function VersionMismatch({ lang, app, close }: { lang: Language; app: Mismatch["app"]; close: () => void }) {
  const t = copyFor(lang).versionNotice;
  return (
    <output className="fixed top-[calc(0.5rem+var(--safe-top))] left-1/2 z-[60] flex w-[28rem] max-w-[calc(100vw-1rem)] -translate-x-1/2 items-baseline gap-2.5 rounded-md border border-border bg-popover px-3.5 py-2.5 text-sm text-popover-foreground shadow-raised">
      <Icon icon={TONE_ICONS.failed} className="text-destructive" />
      <span className="min-w-0 flex-1">{t[app]}</span>
      <button type="button" aria-label={t.close} onClick={close} className="cursor-pointer rounded-sm text-muted-foreground hover:text-foreground">
        <Icon icon={ACTION_ICONS.close} />
      </button>
    </output>
  );
}

/** In Spanwire's app, says when its pages and the deployed web UI differ; nothing otherwise. */
export function VersionNotice({ lang }: { lang: Language }) {
  const { found, close } = useVersionNotice();
  return found ? <VersionMismatch lang={lang} app={found.app} close={close} /> : null;
}
