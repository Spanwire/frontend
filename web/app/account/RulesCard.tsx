// The Account page's card of the commands a person allows from now on (#622, Spanwire ADR 0131): what a rule means in one sentence, the rules
// with delete (after asking), and how to make one when there is none. What it does is useRules'.
import { useState } from "react";
import { useDisplay } from "@/client/display";
import type { Language } from "@/client/language";
import { copyFor, type Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { DialogTitle } from "@/components/ui/dialog";
import { Confirm, Dialog } from "../sessions/SessionDialogs";
import type { PermissionRule } from "./rules";
import { useRules, type Rules } from "./useRules";

type Words = Copy["rules"];

type RowsProps = { t: Words; rules: PermissionRule[]; lang: Language; timeZone: string; busy: string | null; onDelete: (r: PermissionRule) => void };

/** One line for each rule: its words in code, when it was given, and its delete. */
function Rows({ t, rules, lang, timeZone, busy, onDelete }: RowsProps) {
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone });
  return (
    <ul aria-label={t.list} className="grid gap-2" data-testid="rules">
      {rules.map(r => (
        <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-border pb-2 last:border-b-0" data-testid="rule">
          <span className="grid min-w-0 gap-0.5">
            <code className="font-mono text-sm break-all">{r.words}</code>
            <span className="text-label text-muted-foreground">{fill(t.given, { date: date.format(new Date(r.createdAt)) })}</span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={fill(t.deleteRule, { rule: r.words })}
            disabled={busy !== null}
            onClick={() => onDelete(r)}
          >
            <Icon icon={ACTION_ICONS.delete} />
            {t.delete}
          </Button>
        </li>
      ))}
    </ul>
  );
}

type CardProps = { t: Words; lang: Language; timeZone: string; held: Rules };

/** The card, drawn from what the hook holds. */
export function RulesView({ t, lang, timeZone, held }: CardProps) {
  const { rules, busy, remove } = held;
  const [asking, setAsking] = useState<PermissionRule | null>(null);
  return (
    <Card data-testid="rules-card">
      <CardTitle>{t.title}</CardTitle>
      <CardDescription>{t.meaning}</CardDescription>
      {rules === undefined && <output className="text-data text-muted-foreground">{t.reading}</output>}
      {rules === null && <output className="text-data">{t.unreadable}</output>}
      {rules?.length === 0 && <p className="text-data text-muted-foreground">{t.empty}</p>}
      {rules && rules.length > 0 && <Rows t={t} rules={rules} lang={lang} timeZone={timeZone} busy={busy} onDelete={setAsking} />}
      <Dialog open={asking !== null} onClose={() => setAsking(null)} labelledBy="rule-h">
        {asking && (
          <>
            <DialogTitle id="rule-h">{fill(t.deleteTitle, { rule: asking.words })}</DialogTitle>
            <p className="text-sm text-muted-foreground">{fill(t.deleteBody, { rule: asking.words })}</p>
            <Confirm
              keep={t.keep}
              onKeep={() => setAsking(null)}
              confirm={t.delete}
              busy={busy !== null}
              onConfirm={() => void remove(asking).then(() => setAsking(null))}
            />
          </>
        )}
      </Dialog>
    </Card>
  );
}

/** The person's rules on the Account page. */
export function RulesCard({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  const { timeZone } = useDisplay();
  return <RulesView t={t.rules} lang={lang} timeZone={timeZone} held={useRules(t.rules, t.failed)} />;
}
