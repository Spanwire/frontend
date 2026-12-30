// How to use an agent's token just shown: the command that adds Spanwire to Claude Code (Spanwire/spanwire#680).
import { Copyable } from "@/components/Copyable";
import { claudeMcpAdd, pageHub } from "@/components/mcp-install";

/** The strings it shows. */
export type McpInstallCopy = { title: string; label: string; copy: string; copied: string };

/** The command with the token in it, to copy; nothing where the page doesn't know the hub's address. */
export function McpInstall({ token, t }: { token: string; t: McpInstallCopy }) {
  const hub = pageHub();
  if (!hub) {
    return null;
  }
  return (
    <div className="grid gap-1.5">
      <span className="block text-data">{t.title}</span>
      <Copyable text={claudeMcpAdd(hub, token)} label={t.label} testId="mcp-install" t={t} />
    </div>
  );
}
