// Spanwire's own parts of a session's conversation (Spanwire/web #15), which assistant-ui draws by name: a message another agent sent in and
// one the session sent out say from or to whom and that they are kept there, a failed one says so, and a notice is plain text.
import type { ComponentType } from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { spanwireParts } from "@/app/sessions/[station]/[session]/SessionThread";
import { copyFor } from "@/components/copy";

const COPY = copyFor("en").session;
const PARTS = spanwireParts(COPY);
const html = (part: unknown, props: Record<string, unknown>) => renderToStaticMarkup(createElement(part as ComponentType<Record<string, unknown>>, props));

describe("the session's own parts", () => {
  it("draws a message another agent sent in", () => {
    const row = html(PARTS.message, { name: "message", data: { from: "bea", workspace: "team", text: "Please **rebase**." } });
    expect(row).toContain('data-testid="timeline-message"');
    expect(row).toContain("Message from bea in team");
    expect(row).toContain(COPY.keptOnSpanwire);
    expect(row).toContain("<strong>rebase</strong>");
  });

  it("draws a message the session sent through Spanwire, and a notice", () => {
    const sent = { kind: "tool", key: "tool-1", status: "failed", output: "no such agent", sent: { to: "bea", text: "Done." } };
    const row = html(PARTS.sent, { name: "sent", data: sent });
    expect(row).toMatch(/^<div[^>]*data-testid="timeline-sent" data-status="failed"/);
    expect(row).toContain(COPY.keptOnSpanwire);
    // What went wrong is folded away, behind the output's trigger.
    expect(row).toContain(`>${COPY.output}<`);
    expect(html(PARTS.notice, { name: "notice", data: { text: "Context compacted" } })).toContain(">Context compacted</p>");
  });
});
