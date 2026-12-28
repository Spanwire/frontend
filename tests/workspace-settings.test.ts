// The workspace's Settings page (#120): the part the address names, the read over the hub, the forms — inviting, deleting, putting an
// agent in and taking one out — and the page's parts: the workspace's facts, its people and its agents, and Integrations' one line.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MyAgent, Workspace } from "@/client/types";
import type { Part, SettingsRead } from "@/app/workspaces/workspace-settings";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

// The links move through the app's router; rendered on their own, there is none.
vi.mock("@/client/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => "/",
    useSearchParams: () => new URLSearchParams(),
  };
});

const { addableAgents, otherWorkspaces, partOf, readSettings, settingsActions, settingsHref } = await import("@/app/workspaces/workspace-settings");
const { SettingsBody } = await import("@/app/workspaces/WorkspaceSettings");

const T = copyFor("en");
const OPS: Workspace = { id: "w1", name: "Ops", orgId: "o1", org: "Acme", restricted: false, role: "admin", agents: 1, unread: 0 };
const ANA = { personId: "p1", handle: "ana", role: "admin" as const, direct: false, you: true };
const FIXER: MyAgent = {
  id: "a1",
  name: "fixer",
  kind: "claude",
  label: null,
  createdAt: "2026-12-01T00:00:00Z",
  lastSeenAt: null,
  lastActivityAt: null,
  token: null,
  workspaces: [
    { workspaceId: "w1", workspace: "Ops", permissions: ["send", "receive"], allowedRecipients: null, allowedSenders: null, monitor: false },
    { workspaceId: "w2", workspace: "Garden", permissions: ["send"], allowedRecipients: null, allowedSenders: null, monitor: false },
  ],
  session: null,
  grants: { start: false, startStations: null, read: "off", answer: "off", stop: "off" },
};
const IDLE: MyAgent = { ...FIXER, id: "a2", name: "idler", workspaces: [] };

/** A form with these fields. */
function form(fields: Record<string, string>): FormData {
  const f = new FormData();
  Object.entries(fields).forEach(([k, v]) => f.set(k, v));
  return f;
}

/** The page's read, the workspace an admin's with one agent and one of the person's, overridden as a test needs. */
function read(over: Partial<SettingsRead> = {}): SettingsRead {
  return { workspace: OPS, members: [ANA], agents: [{ id: "a1", name: "fixer", person: "ana" }], myAgents: [FIXER], shared: false, ...over };
}

/** The page's forms, answering nothing; the page renders them without sending. */
const FORMS = { invite: async () => null, remove: async () => null, join: async () => null, leave: async () => null };

/** The page's markup for a part and a read. */
function page(part: Part, r: SettingsRead | null): string {
  return renderToStaticMarkup(createElement(SettingsBody, { part, read: r, id: "w1", t: T, forms: FORMS }));
}

afterEach(() => vi.unstubAllGlobals());

describe("the settings page's address and helpers", () => {
  it("names each part's address, General without one", () => {
    expect(settingsHref("w1")).toBe("/workspaces/w1/settings");
    expect(settingsHref("w1", "general")).toBe("/workspaces/w1/settings");
    expect(settingsHref("w1", "members")).toBe("/workspaces/w1/settings?part=members");
    expect(settingsHref("w1", "integrations")).toBe("/workspaces/w1/settings?part=integrations");
  });

  it("takes the part the address names, and General for one it doesn't know", () => {
    expect(partOf(new URLSearchParams())).toBe("general");
    expect(partOf(new URLSearchParams("part=members"))).toBe("members");
    expect(partOf(new URLSearchParams("part=integrations"))).toBe("integrations");
    expect(partOf(new URLSearchParams("part=nowhere"))).toBe("general");
  });

  it("lists the person's agents that are not in the workspace, those in no workspace among them", () => {
    expect(addableAgents([FIXER, IDLE], "w1").map(a => a.id)).toEqual(["a2"]);
    expect(addableAgents([FIXER], "w1")).toEqual([]);
  });

  it("names an agent's workspaces other than this one", () => {
    expect(otherWorkspaces(FIXER, "w1")).toEqual(["Garden"]);
    expect(otherWorkspaces(IDLE, "w1")).toEqual([]);
  });
});

describe("the settings page's read", () => {
  it("reads the workspace, its people and agents, the person's agents, and the marks", async () => {
    hub(
      [200, { workspaces: [OPS] }],
      [200, { members: [ANA] }],
      [200, { agents: [{ id: "a1", name: "fixer", person: "ana" }] }],
      [200, { agents: [FIXER], sort: "recent" }],
      [200, { otherCompany: ["w1"], agents: {} }],
    );
    const r = await readSettings("w1");
    expect(r.workspace).toEqual(OPS);
    expect(r.members).toEqual([ANA]);
    expect(r.agents).toEqual([{ id: "a1", name: "fixer", person: "ana" }]);
    expect(r.myAgents).toEqual([FIXER]);
    expect(r.shared).toBe(true);
  });

  it("shows no workspace when the person's have none with that id, or the hub refused", async () => {
    hub([200, { workspaces: [] }], [200, { members: [] }], [200, { agents: [] }], [200, { agents: [] }], [200, { otherCompany: [], agents: {} }]);
    const r = await readSettings("w1");
    expect(r.workspace).toBeNull();
    expect(r.shared).toBe(false);
    hub([500, {}], [500, {}], [500, {}], [500, {}], [500, {}]);
    const gone = await readSettings("w1");
    expect(gone.workspace).toBeNull();
    expect(gone.members).toEqual([]);
    expect(gone.agents).toEqual([]);
  });
});

describe("the settings page's forms", () => {
  it("puts an agent in and takes one out, invites and deletes, each reading the page again", async () => {
    const asked = hub([201, { added: true }], [200, { removed: true }], [201, { id: "i1" }], [200, { deleted: true }]);
    const after = vi.fn();
    const f = settingsActions(T, after);
    expect(await f.join(null, form({ workspaceId: "w1", agentId: "a2", done: "added" }))).toEqual({ ok: true, note: "added" });
    expect(await f.leave(null, form({ agentId: "a1", workspaceId: "w1", done: "out" }))).toEqual({ ok: true, note: "out" });
    expect(await f.invite(null, form({ workspaceId: "w1", email: " Bo@X.org ", role: "member", done: "sent" }))).toEqual({ ok: true, note: "sent" });
    expect(await f.remove(null, form({ workspaceId: "w1", confirmName: "Ops", done: "gone" }))).toEqual({ ok: true, note: "gone" });
    expect(asked).toEqual([
      ["POST", "/api/v1/workspaces/w1/agents", { agent: "a2" }],
      ["DELETE", "/api/v1/workspaces/w1/agents/a1", undefined],
      ["POST", "/api/v1/invites", { email: "bo@x.org", role: "member", workspaceId: "w1" }],
      ["DELETE", "/api/v1/workspaces/w1?confirmName=Ops", undefined],
    ]);
    expect(after).toHaveBeenCalledTimes(4);
  });
});

describe("the settings page", () => {
  it("waits without an error while it reads, and leads out when the workspace isn't there", () => {
    expect(page("general", null)).toContain(T.workspacesPage.loading);
    const gone = page("general", read({ workspace: null }));
    expect(gone.replaceAll("&#x27;", "'")).toContain(T.workspacesPage.notHere);
    expect(gone).toContain('href="/workspaces"');
  });

  it("marks the part it shows in the nav, with a link to each part", () => {
    const html = page("members", read());
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain(">Members</a>");
    expect(html).toContain('href="/workspaces/w1/settings?part=integrations"');
    expect(html).toContain('href="/workspaces/w1/settings"');
  });

  it("shows the workspace's facts and marks, and the way to delete it only to an admin", () => {
    const admin = page("general", read());
    expect(admin).toContain(">Ops<");
    expect(admin).toContain("Acme");
    expect(admin).toContain(`${T.workspacesPage.role}: ${T.workspacesPage.admin}`);
    expect(admin).toContain(T.workspacesPage.deleteWorkspace);
    const member = page("general", read({ workspace: { ...OPS, role: "member" } }));
    expect(member).not.toContain(T.workspacesPage.deleteWorkspace);
    const marked = page("general", read({ workspace: { ...OPS, restricted: true }, shared: true }));
    expect(marked).toContain(T.workspacesPage.restricted);
    expect(marked).toContain(T.shell.otherCompany);
  });

  it("lists the people with their roles, marks a direct share, and invites only as an admin", () => {
    const admin = page("members", read());
    expect(admin).toContain("ana");
    expect(admin).toContain(T.workspacesPage.email);
    const member = page("members", read({ workspace: { ...OPS, role: "member" }, members: [{ ...ANA, role: "member", direct: true }] }));
    expect(member).not.toContain(T.workspacesPage.email);
    expect(member).toContain(T.workspacesPage.direct);
  });

  it("shows each agent with its owner: the person's own with a way out and its other workspaces, others' without", () => {
    const html = page(
      "members",
      read({
        agents: [
          { id: "a1", name: "fixer", person: "ana" },
          { id: "a9", name: "helper", person: "bo" },
        ],
      }),
    );
    expect(html).toContain("helper");
    expect(html).toContain("(bo)");
    expect(html.match(/Take out/g)).toHaveLength(1);
    expect(html).toContain(T.workspacesPage.alsoIn.replace("{names}", "Garden"));
  });

  it("offers the person's agents that are not in the workspace, and a way to make one when they have none", () => {
    const some = page("members", read({ myAgents: [FIXER, IDLE] }));
    expect(some).toContain(T.workspacesPage.addAgent);
    expect(some).toContain(">idler</option>");
    expect(some).not.toContain(">fixer</option>");
    const allIn = page("members", read({ myAgents: [FIXER] }));
    expect(allIn).toContain(T.workspacesPage.allAgentsIn);
    const none = page("members", read({ myAgents: [] }));
    expect(none).toContain('href="/agents?new=agent"');
    expect(none).toContain(T.newAgent);
  });

  it("holds GitHub for this workspace, which says that it reads first (the placeholder stands where there is no plugin)", () => {
    const html = page("integrations", read());
    expect(html).toContain(T.github.workspace.title);
    expect(html).toContain(T.github.workspace.loading);
  });
});
