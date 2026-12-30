// What the side bar's search shows for tasks and journal entries (#126), and where "every match" leads. Fake data, made up.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { copyFor } from "@/components/copy";
import { SearchResults } from "@/components/shell/SearchResults";
import type { Found } from "@/components/shell/search";

const T = copyFor("en");
const WORDS = {
  sessions: "Sessions",
  messages: "Messages",
  tasks: "Tasks",
  entries: "Journal",
  all: "Every match for “{q}”",
  nothing: "Nothing found.",
  searching: "Searching…",
  results: "Search results",
};

/** The results for "fix" as markup. */
const shown = (found: Found) =>
  renderToStaticMarkup(
    createElement(SearchResults, { query: "fix", found, busy: false, states: {}, taskStates: T.tasks.states, words: WORDS, onOpen: () => {} }),
  );

describe("the side bar's search results", () => {
  it("lists tasks and journal entries under their own headings, and leads to Insights", () => {
    const html = shown({
      sessions: [],
      messages: [],
      tasks: [{ href: "/tasks/t1", name: "fix the deploy", state: "open" }],
      entries: [{ href: "/insights?q=fix&id=e1", name: "chose the new path", under: "Ops" }],
    });
    expect(html).toContain('href="/tasks/t1"');
    expect(html).toContain("fix the deploy");
    expect(html).toContain("chose the new path");
    expect(html).toContain('href="/insights?q=fix"');
    expect(html).not.toContain(WORDS.nothing);
  });

  it("says when nothing was found", () => {
    expect(shown({ sessions: [], messages: [], tasks: [], entries: [] })).toContain(WORDS.nothing);
  });
});
