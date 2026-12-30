// The command that adds the hub's MCP endpoint to an agent's client, with the agent's token (Spanwire/spanwire#680).
import { nativeHub } from "@/client/hub";

/** Claude Code's command, for the hub at `origin`. */
export function claudeMcpAdd(origin: string, token: string): string {
  return `claude mcp add --scope user --transport http spanwire ${origin}/mcp --header "Authorization: Bearer ${token}"`;
}

/** The hub's address as this page knows it: none in Spanwire's app, whose pages aren't served by the hub. */
export function pageHub(): string | undefined {
  return typeof window === "undefined" || nativeHub() ? undefined : window.location.origin;
}
