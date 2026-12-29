// The parts that read for themselves (WEB #149): adding from GitHub, GitHub for a workspace, and the board that shows the first only where
// it is fixed to one workspace.
import { createElement } from "react";
import type { useEffect } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkspaceTasks } from "@/app/tasks/tasks";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

vi.mock("react", async original => ({ ...(await original<{ useEffect: typeof useEffect }>()), useEffect: (effect: () => unknown) => void effect() }));
vi.mock("@/components/shell/Toasts", () => ({ useToast: () => vi.fn() }));
vi.mock("@/app/tasks/SendBox", () => ({ SendBox: () => null }));
vi.mock("@/client/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/tasks", useSearchParams: () => new URLSearchParams() }));

const { AddFromGithub } = await import("@/components/github/AddFromGithub");
const { WorkspaceGithub } = await import("@/components/github/WorkspaceGithub");
const { WorkspaceBoard } = await import("@/app/tasks/TasksView");

beforeEach(() => vi.stubGlobal("window", new EventTarget()));
afterEach(() => vi.unstubAllGlobals());

const COPY = copyFor("en");
const CONNECTIONS = { connections: [{ plugin: "github", connected: true, workspaces: ["w1"], places: [], feeds: [] }] };
const FEEDS_URL = "/api/v1/workspaces/w1/plugins/github/places";

/** A hub for a connected person whose workspace has no feeds yet. */
const connected = () => hub([200, CONNECTIONS], [200, {}], [200, { workspace: "w1", places: [] }]);

/** The board, still connecting, fixed to the workspace or of every workspace. */
function board(workspace?: { id: string; name: string }) {
  const s = { add: vi.fn(), stations: [], agents: [], sessions: [], board: null, lost: false } as unknown as WorkspaceTasks;
  return renderToStaticMarkup(createElement(WorkspaceBoard, { s, disabled: false, t: COPY.tasks, copy: COPY, workspace }));
}

describe("adding from GitHub", () => {
  it("reads the feeds of its workspace, and shows nothing before it knows them", async () => {
    const asked = connected();
    expect(renderToStaticMarkup(createElement(AddFromGithub, { copy: COPY, workspace: "w1" }))).toBe("");
    await vi.waitFor(() => expect(asked.map(a => a[1])).toContain(FEEDS_URL));
  });
});

describe("GitHub for a workspace", () => {
  it("reads for its workspace, and says that it reads", async () => {
    const asked = connected();
    const html = renderToStaticMarkup(createElement(WorkspaceGithub, { copy: COPY, workspace: "w1", fallback: null }));
    expect(html).toContain("Reading the GitHub connection");
    await vi.waitFor(() => expect(asked.map(a => a[1])).toContain(FEEDS_URL));
  });
});

describe("the board", () => {
  it("adds from GitHub into the workspace it is fixed to", async () => {
    const asked = connected();
    expect(board({ id: "w1", name: "Acme" })).toContain(COPY.tasks.connecting);
    await vi.waitFor(() => expect(asked.map(a => a[1])).toContain(FEEDS_URL));
  });

  it("reads nothing of GitHub on the board of every workspace", async () => {
    const asked = connected();
    expect(board()).toContain(COPY.tasks.connecting);
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(asked).toEqual([]);
  });
});
