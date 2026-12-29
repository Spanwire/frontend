// A person allows a command from now on (#622, Spanwire ADR 0131): the permission prompt of a command that can have a rule offers one more
// button with the rule's words; it answers the hub with remember, which relays the prompt's allow_once option to the station; the rule is listed
// on the Account page and deleted there. A prompt whose command has no rule (a push) stays as it was.
import { expect, test, type Page } from "./fixtures";
import { acpDefault, FakeStation, fixture, FIXTURE_SESSION } from "../tests/fake-station";

const REQUEST = `${FIXTURE_SESSION}:2:1`;
const COMMAND = "npx eslint app";
const RULE = "npx eslint";
const PUSH = "git push -u origin fix-login";
const SESSION_PAGE = `/sessions/driven-box/${FIXTURE_SESSION}`;

type Snapshot = { sessions: { sessionId: string; requests: { id: string; kind: string; title: string; at: string }[] | null }[] };

/** The relayed prompt: a plain command the hub reads a rule from, with one allow_once option. */
const PROMPT = {
  jsonrpc: "2.0",
  id: REQUEST,
  method: "session/request_permission",
  params: {
    sessionId: FIXTURE_SESSION,
    toolCall: {
      toolCallId: "toolu_01EslintExample",
      title: COMMAND,
      kind: "execute",
      status: "pending",
      rawInput: { command: COMMAND, description: "Lint the app" },
    },
    options: [
      { optionId: "allow-once", name: "Yes", kind: "allow_once" },
      { optionId: "reject", name: "No", kind: "reject_once" },
    ],
  },
};

/** Signs Bea in, adds a station and connects it with a snapshot that lists the prompt as open. */
async function stationAsking(page: Page, baseURL: string, prompt = PROMPT) {
  await page.goto("/api/test/sign-in?email=bea@example.com&next=/sessions");
  await page.getByRole("button", { name: "Add station" }).first().click();
  await page.getByLabel("Station name").fill("driven-box");
  await page.getByRole("dialog").getByRole("button", { name: "Add station" }).click();
  const install = (await page.getByTestId("install-command").textContent())!;
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  const st = new FakeStation(req => fetch(req), baseURL, install.match(/STATION_TOKEN=(\S+)/)![1]!);
  st.respond = async m => {
    if (m.method === "session/load") {
      await st.postACP(prompt);
    }
    return acpDefault(m);
  };
  expect((await st.connect()).status).toBe(200);
  const snapshot = fixture<Snapshot>("snapshot-driven.json");
  snapshot.sessions.find(x => x.sessionId === FIXTURE_SESSION)!.requests = [
    { id: REQUEST, kind: "permission", title: COMMAND, at: "2026-12-29T09:21:13.004Z" },
  ];
  expect((await st.sendSnapshot(snapshot)).status).toBe(204);
  return st;
}

test("allow a command from now on from its prompt, see the rule on the Account page, delete it", async ({ page, baseURL }) => {
  const st = await stationAsking(page, baseURL!);
  await page.goto(SESSION_PAGE);

  const needsYou = page.getByTestId("needs-you");
  await expect(needsYou).toContainText(COMMAND);
  const button = needsYou.getByRole("button", { name: `Allow ${RULE} from now on` });
  await expect(button).toBeVisible();
  await expect(needsYou.getByTestId("rule-hint")).toContainText("every folder of every station you direct");
  await button.click();

  // The station is answered with the prompt's allow_once option, and the prompt stays as one line.
  await expect
    .poll(() => st.acp.filter(m => m.id === REQUEST && m.result !== undefined))
    .toEqual([{ jsonrpc: "2.0", id: REQUEST, result: { outcome: { outcome: "selected", optionId: "allow-once" } } }]);
  await expect(page.getByTestId("answered").filter({ hasText: COMMAND })).toBeVisible();
  await expect(page.getByTestId("needs-you")).toHaveCount(0);

  await page.goto("/account");
  const card = page.getByTestId("rules-card");
  await expect(card).toContainText("reads only the command's text");
  await expect(card.getByTestId("rule")).toHaveCount(1);
  await expect(card.getByTestId("rule")).toContainText(RULE);

  await card.getByRole("button", { name: `Delete the rule ${RULE}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(card.getByTestId("rule")).toHaveCount(0);
  await expect(card).toContainText("No rules yet");
});

test("a prompt whose command has no rule offers no allow from now on", async ({ page, baseURL }) => {
  const push = structuredClone(PROMPT);
  push.params.toolCall.title = PUSH;
  push.params.toolCall.rawInput.command = PUSH;
  await stationAsking(page, baseURL!, push);
  await page.goto(SESSION_PAGE);
  const needsYou = page.getByTestId("needs-you");
  await expect(needsYou).toContainText(PUSH);
  await expect(needsYou.getByRole("button", { name: "Yes", exact: true })).toBeVisible();
  await expect(needsYou.getByTestId("allow-from-now-on")).toHaveCount(0);
});
