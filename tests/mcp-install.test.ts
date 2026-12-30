// The install command shown with an agent's token (Spanwire/spanwire#680).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { copyFor } from "@/components/copy";
import { McpInstall } from "@/components/McpInstall";
import { claudeMcpAdd } from "@/components/mcp-install";

const T = copyFor("en").grid.mcpInstall;
const shown = () => renderToStaticMarkup(createElement(McpInstall, { token: "sw_abc", t: T }));

afterEach(() => vi.unstubAllGlobals());

describe("the MCP install command", () => {
  it("names the hub's endpoint and the agent's token", () => {
    expect(claudeMcpAdd("https://hub.example", "sw_abc")).toBe(
      'claude mcp add --scope user --transport http spanwire https://hub.example/mcp --header "Authorization: Bearer sw_abc"',
    );
  });

  it("is shown with the address the page is served from", () => {
    vi.stubGlobal("window", { location: { origin: "https://hub.example" } });
    expect(shown()).toContain("https://hub.example/mcp");
    expect(shown()).toContain("Bearer sw_abc");
  });

  it("is left out in Spanwire's app, whose address is not the hub's", () => {
    vi.stubGlobal("window", { location: { origin: "tauri://localhost" }, spanwireNative: { hub: {} } });
    expect(shown()).toBe("");
  });
});
