// The GitHub card's hook (#94) against a fake hub: what it reads, what it says after a return from GitHub, and what its actions do. The
// page is rendered once with effects run as it renders, since these tests have no DOM; what the hook would then set is not looked at.
import { createElement } from "react";
import type { useEffect } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGithub, type Github } from "@/app/account/useGithub";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

const SAY = vi.fn();
const REPLACE = vi.fn();
let query = "";

vi.mock("react", async original => ({ ...(await original<{ useEffect: typeof useEffect }>()), useEffect: (effect: () => unknown) => void effect() }));
vi.mock("@/components/shell/Toasts", () => ({ useToast: () => SAY }));
vi.mock("@/client/navigation", () => ({ useRouter: () => ({ replace: REPLACE }), useSearchParams: () => new URLSearchParams(query) }));

const EN = copyFor("en");
const ASSIGN = vi.fn();

beforeEach(() => {
  query = "";
  vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { assign: ASSIGN } }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** The hook as the card holds it. */
function mount(): Github {
  let held: Github | undefined;
  renderToStaticMarkup(
    createElement(() => {
      held = useGithub(EN);
      return null;
    }),
  );
  return held!;
}

const CONNECTED = { plugin: "github", connected: true, workspaces: ["w1"], places: [] };
const NOTHING: [number, unknown] = [200, { connections: [] }];
const paths = (asked: [string, string, unknown][]) => asked.map(([method, url]) => `${method} ${url}`);

describe("what the hook reads", () => {
  it("reads the connection, and the repositories of a connected person, again after a change", async () => {
    const read: [number, unknown][] = [
      [200, { connections: [CONNECTED] }],
      [200, { operator: false, plugins: [] }],
      [200, { workspaces: [] }],
      [200, { places: [], installUrl: null }],
    ];
    const asked = hub(...read, ...read);
    mount();
    await vi.waitFor(() => expect(asked).toHaveLength(4));
    expect(paths(asked)).toContain("GET /api/v1/plugins/github/places");
    window.dispatchEvent(new Event("hub:changed"));
    await vi.waitFor(() => expect(asked).toHaveLength(8));
  });

  it("says how a return from GitHub ended, and takes it out of the address", () => {
    hub(NOTHING);
    query = "plugin=github&connect=refused";
    mount();
    expect(SAY).toHaveBeenCalledWith(false, EN.github.returned.connect.refused);
    expect(REPLACE).toHaveBeenCalledWith("/account");
  });

  it("says nothing on any other address", () => {
    hub(NOTHING);
    mount();
    expect(SAY).not.toHaveBeenCalled();
    expect(REPLACE).not.toHaveBeenCalled();
  });
});

describe("what the hook does", () => {
  it("opens the address the hub answers for connecting", async () => {
    hub(NOTHING, [200, { url: "https://github.com/login" }], NOTHING);
    mount().connect(["w1"]);
    await vi.waitFor(() => expect(ASSIGN).toHaveBeenCalledWith("https://github.com/login"));
  });

  it("posts the set-up's form to GitHub", async () => {
    const submit = vi.fn();
    const form = { append: vi.fn(), submit };
    vi.stubGlobal("document", { createElement: () => form, body: { append: vi.fn() } });
    hub(NOTHING, [200, { url: "https://github.com/new", fields: {} }], NOTHING);
    mount().setUp("");
    await vi.waitFor(() => expect(submit).toHaveBeenCalled());
  });

  it("says that the choice is saved", async () => {
    hub(NOTHING, [200, CONNECTED], NOTHING);
    mount().save([], ["w1"]);
    await vi.waitFor(() => expect(SAY).toHaveBeenCalledWith(true, EN.github.saved));
  });

  it("says that GitHub is disconnected", async () => {
    hub(NOTHING, [200, { disconnected: true }], NOTHING);
    mount().disconnect();
    await vi.waitFor(() => expect(SAY).toHaveBeenCalledWith(true, EN.github.disconnected));
  });

  it("says why the hub refused, and stays on the page", async () => {
    hub(NOTHING, [409, { error: "the plugin is down" }]);
    mount().connect(["w1"]);
    await vi.waitFor(() => expect(SAY).toHaveBeenCalledWith(false, expect.stringContaining("the plugin is down")));
    expect(ASSIGN).not.toHaveBeenCalled();
  });
});

describe("what the hook does without an answer, and in the app", () => {
  it("says that Spanwire couldn't be reached when a call fails or a proxy answers for the hub", async () => {
    const text = `${EN.failed} ${EN.github.unreachable}`;
    vi.stubGlobal("fetch", async () => new Response("<html>bad gateway</html>", { status: 502 }));
    mount().connect(["w1"]);
    await vi.waitFor(() => expect(SAY).toHaveBeenCalledWith(false, text));
    SAY.mockClear();
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("offline")));
    mount().save([], ["w1"]);
    await vi.waitFor(() => expect(SAY).toHaveBeenCalledWith(false, text));
  });

  it("knows whether it runs in Spanwire's app", () => {
    hub(NOTHING);
    expect(mount().inApp).toBe(false);
    Object.assign(window, { spanwireNative: { hub: { request: async () => ({ status: 200, body: { connections: [] } }) } } });
    expect(mount().inApp).toBe(true);
  });
});
