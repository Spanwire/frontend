// The person's own Claude token (Spanwire #721): pasted, replaced or removed here, never shown again. A hub that keeps none shows no card.
import { useState } from "react";
import type { Language } from "@/client/language";
import { copyFor } from "@/components/copy";
import { fill } from "@/components/fill";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useClaudeToken } from "./useClaudeToken";

/** The card: its state in words, the field to paste into, and removing. */
export function ClaudeTokenCard({ lang }: { lang: Language }) {
  const t = copyFor(lang).claude;
  const { state, busy, error, save } = useClaudeToken();
  const [token, setToken] = useState("");
  if (!state?.available) {
    return null;
  }
  return (
    <Card data-testid="claude-token-card">
      <CardTitle>{t.title}</CardTitle>
      <CardDescription>{t.hint}</CardDescription>
      <p className="text-sm">{state.since ? fill(t.since, { date: new Date(state.since).toLocaleDateString(lang) }) : t.none}</p>
      <form
        className="flex flex-wrap items-baseline gap-3"
        onSubmit={e => {
          e.preventDefault();
          void save(token).then(ok => ok && setToken(""));
        }}
      >
        <Input aria-label={t.label} type="password" autoComplete="off" className="w-80 max-w-full" value={token} onChange={e => setToken(e.target.value)} />
        <Button type="submit" variant="outline" disabled={busy || !token.trim()}>
          {t.save}
        </Button>
        {state.since && (
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void save(null)}>
            {t.remove}
          </Button>
        )}
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {fill(t.failed, { error })}
        </p>
      )}
    </Card>
  );
}
