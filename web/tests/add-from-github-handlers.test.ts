// Adding a GitHub issue from the Tasks page (WEB #149): what the dialog's buttons, fields and closing call.
import { createElement, type ReactNode } from "react";
import type { useEffect } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyFor } from "@/components/copy";
import { useAddFromGithub, type AddFromGithubState } from "@/components/github/useAddFromGithub";

type Change = (event: { target: { value: string } }) => void;

/** The handlers of what was rendered last: buttons by their accessible name, then the fields, the selects in order (repository, who does it) and the dialog. */
const SEEN = vi.hoisted(() => ({
  buttons: new Map<string, () => void>(),
  input: undefined as Change | undefined,
  selects: [] as Change[],
  openChange: undefined as ((open: boolean) => void) | undefined,
}));

vi.mock("react", async original => ({ ...(await original<{ useEffect: typeof useEffect }>()), useEffect: (effect: () => unknown) => void effect() }));
vi.mock("@/components/shell/Toasts", () => ({ useToast: () => vi.fn() }));
vi.mock("@/components/ui/button", () => ({
  Button: (p: { "aria-label"?: string; onClick: () => void }) => {
    SEEN.buttons.set(p["aria-label"] ?? "", p.onClick);
    return null;
  },
}));
vi.mock("@/components/ui/input", () => ({
  Input: (p: { onChange: Change }) => {
    SEEN.input = p.onChange;
    return null;
  },
}));
vi.mock("@/components/ui/native-select", () => ({
  NativeSelect: (p: { onChange: Change }) => {
    SEEN.selects.push(p.onChange);
    return null;
  },
  NativeSelectOption: () => null,
}));
vi.mock("@/components/ui/dialog", () => ({
  Dialog: (p: { children: ReactNode; onOpenChange: (open: boolean) => void }) => {
    SEEN.openChange = p.onOpenChange;
    return p.children;
  },
  DialogContent: (p: { children: ReactNode }) => p.children,
  DialogHeader: (p: { children: ReactNode }) => p.children,
  DialogTitle: (p: { children: ReactNode }) => p.children,
  DialogDescription: (p: { children: ReactNode }) => p.children,
}));

const { AddFromGithubView } = await import("@/components/github/AddFromGithub");

beforeEach(() => vi.stubGlobal("window", new EventTarget()));
afterEach(() => {
  vi.unstubAllGlobals();
  SEEN.buttons.clear();
  SEEN.selects.length = 0;
});

const APP = "acme/app";
const WEB = "acme/web";
const ISSUE = { key: `${WEB}#3`, title: "Broken link", url: `https://github.com/${WEB}/issues/3`, author: null };

/** The view with one repository's issue and another that failed, and every action recorded. */
function show() {
  const state: AddFromGithubState = {
    visible: true,
    feeds: [APP, WEB],
    open: true,
    listings: [
      { place: APP, issues: [], reading: false, refusal: { status: 409, error: "connect again" } },
      { place: WEB, issues: [ISSUE], reading: false, refusal: null },
    ],
    query: "",
    repo: "",
    agent: "automatic",
    picked: {},
    busy: false,
    openDialog: vi.fn(),
    closeDialog: vi.fn(),
    retry: vi.fn(),
    pick: vi.fn(),
    setQuery: vi.fn(),
    setRepo: vi.fn(),
    setAgent: vi.fn(),
  };
  SEEN.selects.length = 0;
  renderToStaticMarkup(createElement(AddFromGithubView, { copy: copyFor("en"), state }));
  return state;
}

describe("the dialog's actions", () => {
  it("picks an issue with its repository", () => {
    const state = show();
    SEEN.buttons.get(`Put ${ISSUE.key} on the board`)!();
    expect(state.pick).toHaveBeenCalledWith(WEB, ISSUE.key);
  });

  it("retries the repository that failed", () => {
    const state = show();
    SEEN.buttons.get(`Try again for ${APP}`)!();
    expect(state.retry).toHaveBeenCalledWith(APP);
  });

  it("filters by what is typed and by the chosen repository", () => {
    const state = show();
    SEEN.input!({ target: { value: "broken" } });
    SEEN.selects[0]!({ target: { value: WEB } });
    expect(state.setQuery).toHaveBeenCalledWith("broken");
    expect(state.setRepo).toHaveBeenCalledWith(WEB);
  });

  it("chooses who does the task: automatic, or Claude Code", () => {
    const state = show();
    SEEN.selects[1]!({ target: { value: "claude-code" } });
    SEEN.selects[1]!({ target: { value: "automatic" } });
    expect(state.setAgent).toHaveBeenNthCalledWith(1, "claude-code");
    expect(state.setAgent).toHaveBeenNthCalledWith(2, "automatic");
  });

  it("opens and closes with the dialog", () => {
    const state = show();
    SEEN.openChange!(true);
    expect(state.openDialog).toHaveBeenCalledTimes(1);
    expect(state.closeDialog).not.toHaveBeenCalled();
    SEEN.openChange!(false);
    expect(state.closeDialog).toHaveBeenCalledTimes(1);
  });
});

describe("closing", () => {
  it("closes the dialog that was opened", () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ connections: [] })));
    const open: boolean[] = [];
    // A state set while rendering renders again, so each step is seen by the next one.
    renderToStaticMarkup(
      createElement(() => {
        const state = useAddFromGithub(copyFor("en"), "w1");
        open.push(state.open);
        if (open.length === 1) {
          state.openDialog();
        } else if (open.length === 2) {
          state.closeDialog();
        }
        return null;
      }),
    );
    expect(open).toEqual([false, true, false]);
  });
});
