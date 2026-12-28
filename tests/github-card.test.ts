// The Account page's GitHub card (#94): what it reads and asks of the hub, what a return from GitHub says, and what the card shows to an
// operator, to a person before and after connecting, and in an installation without the plugin.
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { disconnect, postForm, readGithub, readPlaces, returnOf, saveChoice, startConnection, startSetup, type GithubRead } from "@/app/account/github";
import { returnText, type Github } from "@/app/account/useGithub";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

vi.mock("@/components/ui/dialog", () => ({
  Dialog: () => null,
  DialogContent: (p: { children: ReactNode }) => p.children,
  DialogTitle: (p: { children: ReactNode }) => p.children,
}));

const { GithubView, setupText } = await import("@/app/account/GithubCard");

afterEach(() => vi.unstubAllGlobals());

const CONNECTION = { plugin: "github", connected: true, workspaces: ["w1"], places: ["acme/app"] };
const WORKSPACES = { workspaces: [{ id: "w1", name: "Studio", role: "admin" }] };

const APP_URL = "https://github.com/apps/x";
const BEFORE: GithubRead = { connected: true, workspaces: ["w1"], places: [], setup: null, choices: [{ id: "w1", name: "Studio" }] };
const AUTHORIZE = "https://github.com/login";

describe("what the GitHub card reads", () => {
  it("is nothing without the plugin, and nothing else is asked", async () => {
    const asked = hub([200, { connections: [] }]);
    expect(await readGithub()).toBeNull();
    expect(asked).toEqual([["GET", "/api/v1/plugin-connections", undefined]]);
  });

  it("is nothing at a hub from before plugins", async () => {
    hub([404, { error: "not found" }]);
    expect(await readGithub()).toBeNull();
  });

  it("is the connection, the set-up for an operator, and the workspaces", async () => {
    const setup = { name: "github", state: "ready", setUp: true };
    hub([200, { connections: [CONNECTION] }], [200, { operator: true, plugins: [setup] }], [200, WORKSPACES]);
    expect(await readGithub()).toEqual({ connected: true, workspaces: ["w1"], places: ["acme/app"], setup, choices: [{ id: "w1", name: "Studio" }] });
  });

  it("has no set-up for anyone else", async () => {
    hub([200, { connections: [CONNECTION] }], [200, { operator: false, plugins: [] }], [200, WORKSPACES]);
    expect((await readGithub())?.setup).toBeNull();
  });
});

describe("what the GitHub card reads while the hub doesn't answer", () => {
  it("keeps what it showed when the connection can't be read", async () => {
    hub([500, { error: "broken" }]);
    expect(await readGithub(BEFORE)).toBe(BEFORE);
    vi.stubGlobal("fetch", async () => new Response("<html>bad gateway</html>", { status: 502 }));
    expect(await readGithub(BEFORE)).toBe(BEFORE);
  });

  it("says nothing about workspaces it couldn't read, rather than that there are none", async () => {
    hub([200, { connections: [CONNECTION] }], [200, { operator: false, plugins: [] }], [403, { error: "no" }]);
    expect((await readGithub())?.choices).toBeNull();
    hub([200, { connections: [CONNECTION] }], [500, {}], [500, {}]);
    expect(await readGithub(BEFORE)).toMatchObject({ choices: BEFORE.choices, setup: null });
  });
});

describe("the repositories the GitHub card lists", () => {
  it("are names, with where to give the App more, or the refusal", async () => {
    hub([200, { places: [{ place: "acme/app", host: "github.com", path: "acme/app" }], installUrl: APP_URL }]);
    expect(await readPlaces()).toEqual({ ok: true, places: ["acme/app"], installUrl: APP_URL });
    hub([409, { error: "connect again" }]);
    expect(await readPlaces()).toEqual({ ok: false, status: 409, error: "connect again" });
  });
});

describe("what the GitHub card asks", () => {
  it("starts the set-up, with an organization only when one is named", async () => {
    const form = { url: "https://github.com/settings/apps/new", fields: { manifest: "{}" } };
    const asked = hub([200, form], [200, form]);
    expect(await startSetup("  ")).toEqual({ ok: true, ...form });
    await startSetup(" acme ");
    expect(asked).toEqual([
      ["POST", "/api/v1/plugins/github/setup", {}],
      ["POST", "/api/v1/plugins/github/setup", { organization: "acme" }],
    ]);
  });

  it("connects, saves the choice and disconnects", async () => {
    const asked = hub([200, { url: AUTHORIZE }], [200, CONNECTION], [200, { disconnected: true }]);
    expect(await startConnection(["w1"])).toEqual({ ok: true, url: AUTHORIZE });
    expect(await saveChoice(["acme/app"], ["w1"])).toEqual({ ok: true });
    expect(await disconnect()).toEqual({ ok: true });
    expect(asked).toEqual([
      ["POST", "/api/v1/plugins/github/connect", { workspaces: ["w1"] }],
      ["PUT", "/api/v1/plugins/github/connection", { places: ["acme/app"], workspaces: ["w1"] }],
      ["DELETE", "/api/v1/plugins/github/connection", undefined],
    ]);
  });

  it("says why the hub refused", async () => {
    hub([403, { error: "no" }], [403, { error: "no" }], [409, { error: "down" }], [404, { error: "gone" }]);
    expect(await startSetup("")).toEqual({ ok: false, status: 403, error: "no" });
    expect(await startConnection(["w1"])).toEqual({ ok: false, status: 403, error: "no" });
    expect(await saveChoice([], ["w1"])).toEqual({ ok: false, status: 409, error: "down" });
    expect(await disconnect()).toEqual({ ok: false, status: 404, error: "gone" });
  });
});

describe("the set-up of the App", () => {
  it("posts the App's manifest as a form", () => {
    const inputs: Record<string, string>[] = [];
    const form = { method: "", action: "", append: (i: Record<string, string>) => inputs.push(i), submit: vi.fn() };
    vi.stubGlobal("document", { createElement: (tag: string) => (tag === "form" ? form : {}), body: { append: vi.fn() } });
    postForm("https://github.com/new", { manifest: "{}" });
    expect([form.method, form.action]).toEqual(["post", "https://github.com/new"]);
    expect(inputs).toEqual([{ type: "hidden", name: "manifest", value: "{}" }]);
    expect(form.submit).toHaveBeenCalled();
  });
});

describe("a return from GitHub", () => {
  const back = (query: string) => returnOf(new URLSearchParams(query));

  it("is read from the address the hub sends the browser to", () => {
    expect(back("plugin=github&setup=done")).toEqual({ step: "setup", result: "done" });
    expect(back("plugin=github&connect=refused")).toEqual({ step: "connect", result: "refused" });
    expect([back(""), back("plugin=gitlab&setup=done"), back("plugin=github&setup=maybe")]).toEqual([null, null, null]);
  });

  it("says each end in both languages", () => {
    expect(returnText(copyFor("en").github, { step: "setup", result: "failed" })).toContain("didn't work");
    expect(returnText(copyFor("de").github, { step: "connect", result: "done" })).toContain("verbunden");
  });
});

const READ: GithubRead = { connected: false, workspaces: [], places: [], setup: null, choices: [{ id: "w1", name: "Studio" }] };
const noop = () => {};

function show(github: Partial<Github>, lang: "en" | "de" = "en") {
  const all: Github = { read: READ, places: null, busy: false, inApp: false, setUp: noop, connect: noop, save: noop, disconnect: noop, retry: noop, ...github };
  return renderToStaticMarkup(createElement(GithubView, { copy: copyFor(lang), github: all }));
}

describe("the GitHub card", () => {
  const t = copyFor("en").github;

  it("shows nothing without the plugin", () => {
    expect(show({ read: null })).toBe("");
  });

  it("says before connecting who reads an issue, with the workspaces to tick", () => {
    const html = show({});
    expect(html).toContain("everybody in the chosen workspaces");
    expect(html).toContain("Studio");
    expect(html).toContain(t.connect);
    expect(html).not.toContain(t.appTitle);
    expect(show({}, "de")).toContain("erreichen alle");
  });

  it("offers an operator the set-up, and no connecting before the App is made", () => {
    const html = show({ read: { ...READ, setup: { name: "github", state: "ready", setUp: false } } });
    expect(html).toContain(t.notSetUp);
    expect(html).toContain(t.organization);
    expect(html).toContain(t.setUp);
    expect(html).not.toContain(t.connect);
  });

  it("tells an operator how the App stands", () => {
    expect(setupText(t, { name: "github", state: "ready", setUp: true })).toBe(t.isSetUp);
    expect(setupText(t, { name: "github", state: "ready", setUp: null })).toBe(t.setUpUnknown);
    expect(setupText(t, { name: "github", state: "down", setUp: null })).toBe(t.state.down);
  });
});

describe("the GitHub card of a connected person", () => {
  const t = copyFor("en").github;
  const connected = { ...READ, connected: true, workspaces: ["w1"], places: ["acme/app"] };

  it("reads the repositories of a connected person", () => {
    expect(show({ read: connected })).toContain(t.reading);
  });

  it("lists the repositories, the way to give the App more, and disconnecting", () => {
    const html = show({ read: connected, places: { ok: true, places: ["acme/app", "acme/web"], installUrl: APP_URL } });
    expect(html).toContain("Chosen repositories: 1");
    expect(html).toContain("acme/web");
    expect(html).toContain(`href="${APP_URL}"`);
    expect(html).toContain(t.save);
    expect(html).toContain(t.disconnect);
  });

  it("says when the App reaches no repository", () => {
    expect(show({ read: connected, places: { ok: true, places: [], installUrl: null } })).toContain(t.noRepositories);
  });

  it("says that repositories per workspace and issues are in each covered workspace's Settings, with links", () => {
    const html = show({ read: connected });
    expect(html).toContain("in the workspace&#x27;s Settings");
    expect(html).toContain('href="/workspaces/w1/settings?part=integrations"');
    expect(html).toContain("Studio: Integrations");
    expect(show({ read: connected }, "de")).toContain("Einstellungen des Arbeitsbereichs");
    expect(html).not.toContain("Put on the board");
  });

  it("has no such line when no covered workspace can be named", () => {
    expect(show({ read: { ...connected, choices: null } })).not.toContain("Integrations");
    expect(show({ read: { ...connected, workspaces: [] } })).not.toContain("Integrations");
  });

  it("offers to try or connect again when the repositories can't be read", () => {
    const html = show({ read: connected, places: { ok: false, status: 409, error: "connect again on the page" } });
    expect(html).toContain("connect again on the page");
    expect(html).toContain(t.retry);
    expect(html).toContain(t.reconnect);
    expect(html).toContain(t.disconnect);
  });
});

describe("the GitHub card in Spanwire's app, and when something couldn't be read", () => {
  const t = copyFor("en").github;
  const connected = { ...READ, connected: true, workspaces: ["w1"] };

  it("offers no connecting and no set-up in the app, and says where they are done", () => {
    const html = show({ inApp: true, read: { ...READ, setup: { name: "github", state: "ready", setUp: false } } });
    expect(html).toContain(t.inBrowser);
    expect(html).not.toContain(t.setUp);
    const person = show({ inApp: true });
    expect(person).toContain(t.inBrowser);
    expect(person).not.toContain(t.connect);
    expect(show({ inApp: true, read: connected, places: { ok: false, status: 409, error: "x" } })).not.toContain(t.reconnect);
  });

  it("offers to try again when the workspaces couldn't be read", () => {
    const html = show({ read: { ...READ, choices: null } });
    expect(html).toContain("couldn&#x27;t be read");
    expect(html).toContain(t.retry);
    expect(html).not.toContain(t.noWorkspaces);
  });

  it("says that Spanwire couldn't be reached", () => {
    expect(show({ read: connected, places: { ok: false, status: 0, error: "" } })).toContain("couldn&#x27;t be reached");
  });
});
