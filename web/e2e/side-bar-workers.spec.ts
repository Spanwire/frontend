// The side bar leaves out the workers a listed session started (#151, Spanwire ADR 0133): the hub names the starter's session, a worker
// that waits on the person keeps its row under Needs you, a pinned one stays, and the Stations page lists every session.
import { expect, test, type Page } from "./fixtures";
import { acpDefault, fixture, type FakeStation } from "../tests/fake-station";
import { bindSession, connectDrivenStation, makeAgent, signInWithWorkspace } from "./seed";

const LEAD = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const WORKER = "5f0e2a91-7c34-4d8b-9a16-3e8c4b7d1f20";

type Snapshot = { sessions: ({ sessionId: string } & Record<string, unknown>)[] } & Record<string, unknown>;

/** The driven station's snapshot with one more session, the worker, in `state`. */
function withWorker(state: "needs_you" | "working"): Snapshot {
  const snapshot = fixture<Snapshot>("snapshot-driven.json");
  const lead = snapshot.sessions.find(x => x.sessionId === LEAD)!;
  const worker = { ...lead, sessionId: WORKER, shortId: WORKER.slice(0, 8), name: "devbox-9c2e", firstRequest: "Run the migration tests", state, requests: [] };
  return { ...snapshot, sessions: [...snapshot.sessions, worker] };
}

/** The lead calls start_session at /mcp with its token. */
async function startSession(baseURL: string, token: string, workspace: string) {
  const res = await fetch(`${baseURL}/mcp`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": "tools/call",
      "mcp-name": "start_session",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "start_session",
        arguments: { station: "devbox", name: "tester", prompt: "Run the migration tests", workspaces: [workspace] },
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "e2e", version: "0" },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
  const { result } = (await res.json()) as { result?: { isError?: boolean } };
  expect(result?.isError ?? false, JSON.stringify(result)).toBe(false);
}

/** The side bar's group under `name`. */
const group = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Navigation" })
    .locator("section")
    .filter({ has: page.getByRole("heading", { name }) });

/** A lead bound to the station's session, allowed to start sessions, starts the worker; the station is returned before it reports it. */
async function leadStartsWorker(page: Page, baseURL: string) {
  await signInWithWorkspace(page, "wilma@example.com", "Release");
  await page.goto("/agents");
  const dialog = await makeAgent(page, "Release", "lead");
  const token = (await dialog.getByTestId("agent-token").textContent())!.trim();
  const station = await connectDrivenStation(page, baseURL, "devbox");
  await bindSession(page, "lead", "devbox", LEAD);
  await page.goto("/agents");
  await page.getByTestId("agent-row").getByRole("link", { name: "lead" }).click();
  const saved = page.waitForResponse(r => r.request().method() === "PATCH");
  await page.getByTestId("agent-grants").getByRole("checkbox", { name: "Start sessions" }).check();
  expect((await saved).status()).toBe(200);

  station.respond = m => (m.method === "session/new" ? [{ jsonrpc: "2.0", id: m.id, result: { sessionId: WORKER } }] : acpDefault(m));
  await startSession(baseURL, token, "Release");
  expect((await station.sendSnapshot(withWorker("needs_you"))).status).toBe(204);
  return station;
}

/** Pinned while it has a row, a worker stays under Pinned when it works again, until it is unpinned. */
async function pinnedWorkerStays(page: Page, station: FakeStation) {
  const nav = page.getByRole("navigation", { name: "Navigation" });
  expect((await station.sendSnapshot(withWorker("needs_you"))).status).toBe(204);
  await page.reload();
  await nav.getByRole("button", { name: "Pin Run the migration tests" }).click();
  expect((await station.sendSnapshot(withWorker("working"))).status).toBe(204);
  await page.reload();
  await expect(group(page, "Pinned").locator(`a[href$="/${WORKER}"]`)).toBeVisible();
  await nav.getByRole("button", { name: "Unpin Run the migration tests" }).click();
}

test("a worker an agent's session started has a row in the side bar only while it waits on the person or is pinned", async ({ page, baseURL }) => {
  const station = await leadStartsWorker(page, baseURL!);
  expect((await station.sendSnapshot(withWorker("needs_you"))).status).toBe(204);

  // Every workspace chosen, so that nothing is left out for its workspace (#122).
  await page.evaluate(() => localStorage.setItem("spanwire.workspace", "all"));
  await page.goto("/agents");
  const nav = page.getByRole("navigation", { name: "Navigation" });
  const row = nav.locator(`a[href$="/${WORKER}"]`);
  await expect(group(page, "Needs you").locator(`a[href$="/${WORKER}"]`)).toBeVisible();

  // The side bar reads the sessions once per page, so it is opened again. The lead's row first: it shows the list is read.
  expect((await station.sendSnapshot(withWorker("working"))).status).toBe(204);
  await page.reload();
  await expect(nav.locator(`a[href$="/${LEAD}"]`)).toBeVisible();
  await expect(row).toHaveCount(0);

  await pinnedWorkerStays(page, station);
  await expect(row).toHaveCount(0);

  await page.goto("/sessions/devbox");
  await expect(page.getByRole("main").locator(`a[href$="/${WORKER}"]`).first()).toBeVisible();
});
