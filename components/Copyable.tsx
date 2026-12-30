// A text to take elsewhere (a key, a command): in monospace, with a button that copies it.
import { useState } from "react";
import { copyText } from "@/components/copy-text";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";

type Props = { text: string; label: string; testId: string; t: { copy: string; copied: string } };

/** A text in monospace with a button that copies it; `label` says what the button copies. */
export function Copyable({ text, label, testId, t }: Props) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    setCopied(await copyText(text));
  }
  return (
    <div className="flex items-start gap-2">
      <code data-testid={testId} className="block flex-1 rounded-2xl border border-border bg-card px-3 py-2 font-mono text-data break-all">
        {text}
      </code>
      <Button type="button" variant="secondary" size="sm" aria-label={label} onClick={copy}>
        <Icon icon={copied ? ACTION_ICONS.copied : ACTION_ICONS.copy} />
        {copied ? t.copied : t.copy}
      </Button>
    </div>
  );
}
