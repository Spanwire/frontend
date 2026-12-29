// Getting from a session to the agent it works as (web#128): the Stations list's row and the session page's header name the agent, as a
// link when it is one of the person's own.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Intro } from "@/app/sessions/[station]/[session]/SessionPage";
import { AgentLine } from "@/app/sessions/Workspaces";
import { copyFor } from "@/components/copy";

vi.mock("@/client/navigation", async original => ({ ...(await original()), useRouter: () => ({ push: () => {} }) }));

const T = copyFor("en");
const HREF = "/agents?id=a1";

describe("a session's row", () => {
  const row = (href?: string) => renderToStaticMarkup(createElement(AgentLine, { agent: "fixer", href, places: [], t: T.sessions }));

  it("links its agent's name to the agent's page", () => {
    expect(row(HREF)).toMatch(/<a href="\/agents\?id=a1"[^>]*>agent fixer<\/a>/);
  });

  it("only names an agent that isn't the person's own", () => {
    expect(row()).toContain("agent fixer");
    expect(row()).not.toContain("<a ");
  });
});

describe("a session page's header", () => {
  const intro = `laptop${T.session.agentPart} · in ops`;
  const header = (href?: string) => renderToStaticMarkup(createElement(Intro, { intro, agent: { name: "fixer", href }, t: T.session }));

  it("puts the agent's name where the intro leaves room for it, linking to its page", () => {
    expect(header(HREF)).toMatch(/works as agent <a href="\/agents\?id=a1"[^>]*>fixer<\/a> · in ops/);
  });

  it("only names an agent that isn't the person's own", () => {
    expect(header()).toContain("works as agent fixer · in ops");
  });
});
