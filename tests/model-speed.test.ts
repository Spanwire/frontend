// A station's agents' model speed on its row (#91): how fast each local model writes, the number rounded, a title naming the agent and when
// it was measured, and nothing for an agent without a speed or a station without a host.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CodingAgent, StationView } from "@/client/types";
import { speedsOf } from "@/app/sessions/session-text";
import { SpeedBadges } from "@/app/sessions/StationParts";
import { copyFor } from "@/components/copy";

const EN = copyFor("en").sessions;
const DE = copyFor("de").sessions;
const NOW = Date.parse("2026-12-05T09:30:00.000Z");
const AT = "2026-12-05T09:20:00.000Z";
const CLAUDE_CODE = "claude-code";
const agent = (id: string, name: string, speed: CodingAgent["speed"]): CodingAgent => ({ id, name, speed }) as unknown as CodingAgent;
const station = (agents: CodingAgent[] | null) => ({ id: "s1", name: "devbox", host: agents === null ? null : { agents } }) as unknown as StationView;

describe("a station's model speed (#91)", () => {
  it("says the number and the title in both languages", () => {
    const s = station([agent("a1", CLAUDE_CODE, { tokensPerSecond: 42.6, at: AT })]);
    expect(speedsOf(s, NOW, EN)).toEqual([
      { id: "a1", text: "43 tokens/s", title: "claude-code's model writes 43 tokens a second, measured from its sessions' answers 10 min ago." },
    ]);
    expect(speedsOf(s, NOW, DE)).toEqual([
      {
        id: "a1",
        text: "43 Tokens/s",
        title: "Das Modell von claude-code schreibt 43 Tokens pro Sekunde, gemessen vor 10 min an den Antworten seiner Sitzungen.",
      },
    ]);
  });

  it("rounds the number to a whole one", () => {
    expect(speedsOf(station([agent("a1", CLAUDE_CODE, { tokensPerSecond: 12.4, at: AT })]), NOW, EN)[0]?.text).toBe("12 tokens/s");
    expect(speedsOf(station([agent("a1", CLAUDE_CODE, { tokensPerSecond: 12.6, at: AT })]), NOW, EN)[0]?.text).toBe("13 tokens/s");
  });

  it("shows a badge for each agent with a speed", () => {
    const s = station([agent("a1", CLAUDE_CODE, { tokensPerSecond: 42, at: AT }), agent("a2", "qwen-code", { tokensPerSecond: 30, at: AT })]);
    const html = renderToStaticMarkup(createElement(SpeedBadges, { s, now: NOW, t: EN }));
    expect(html.match(/data-testid="model-speed"/g)).toHaveLength(2);
  });

  it("shows nothing for an agent without a speed", () => {
    const s = station([agent("a1", CLAUDE_CODE, null)]);
    expect(speedsOf(s, NOW, EN)).toEqual([]);
    expect(renderToStaticMarkup(createElement(SpeedBadges, { s, now: NOW, t: EN }))).toBe("");
  });

  it("shows nothing for a station without a host", () => {
    const s = station(null);
    expect(speedsOf(s, NOW, EN)).toEqual([]);
    expect(renderToStaticMarkup(createElement(SpeedBadges, { s, now: NOW, t: EN }))).toBe("");
  });
});
