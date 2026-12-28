// The agents a station can start, shown under its name (#106): every agent it reports, in its order, a local one with its model, and
// nothing for a station that reports none.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CodingAgent, StationView } from "@/client/types";
import { agentsLine } from "@/app/sessions/session-text";
import { AgentsLine } from "@/app/sessions/StationParts";
import { copyFor } from "@/components/copy";

const EN = copyFor("en").sessions;
const DE = copyFor("de").sessions;
const agent = (id: string, name: string, model: string | null): CodingAgent => ({ id, name, model }) as unknown as CodingAgent;
const station = (agents: CodingAgent[] | null, online = true) =>
  ({ id: "s1", name: "devbox", online, host: agents === null ? null : { agents } }) as unknown as StationView;
const MODEL = "some-model";
const TWO = [agent("claude-code", "Claude Code", null), agent("opencode", "OpenCode", MODEL)];
const LINE = `Claude Code, OpenCode · ${MODEL}`;

describe("a station's agents (#106)", () => {
  it("lists every agent in the station's order, a local one with its model, in English and in German", () => {
    expect(agentsLine(station(TWO), EN)).toBe(LINE);
    expect(agentsLine(station(TWO), DE)).toBe(LINE);
  });

  it("shows an agent's id when its name is empty", () => {
    const id = "some-agent";
    expect(agentsLine(station([agent(id, "", null)]), EN)).toBe(id);
    expect(agentsLine(station([agent(id, "", MODEL)]), EN)).toBe(`${id} · ${MODEL}`);
  });

  it("is null, and the component renders nothing, for a station without a host or with no agents", () => {
    expect(agentsLine(station(null), EN)).toBeNull();
    expect(agentsLine(station([]), EN)).toBeNull();
    expect(renderToStaticMarkup(createElement(AgentsLine, { s: station(null), t: EN }))).toBe("");
    expect(renderToStaticMarkup(createElement(AgentsLine, { s: station([]), t: EN }))).toBe("");
  });

  it("still shows the agents an offline station reported last", () => {
    const s = station(TWO, false);
    expect(agentsLine(s, EN)).toBe(LINE);
    expect(renderToStaticMarkup(createElement(AgentsLine, { s, t: EN }))).toContain(LINE);
  });

  it("renders the line with a label for screen readers", () => {
    const html = renderToStaticMarkup(createElement(AgentsLine, { s: station(TWO), t: EN }));
    expect(html).toContain('data-testid="station-agents"');
    expect(html).toContain(`<span class="sr-only">${EN.agentsLabel} </span>`);
    expect(html).toContain(LINE);
    const german = renderToStaticMarkup(createElement(AgentsLine, { s: station(TWO), t: DE }));
    expect(german).toContain(`<span class="sr-only">${DE.agentsLabel} </span>`);
    expect(german).toContain(LINE);
  });
});
