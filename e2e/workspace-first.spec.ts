// The workspace-first UI (WEB #127, part of #119): the side bar's workspace choice carries through Overview, Tasks and Insights and
// survives a reload; two browsers hold different choices at once; "Needs you" stays whole; the Overview's send box sends into the
// chosen workspace; and a workspace's Settings page puts an agent into a second workspace and takes it out again.
import { expect, test, type Page } from "./fixtures";
import { fixture } from "../tests/fake-station";
import { accessible, bindSession, connectDrivenStation, makeAgent, newWorkspace, seedTask, signInWithWorkspace, workspaceIds, writeAsYourself } from "./seed";

const ALPHA = "Alpha";
const BETA = "Beta";
const ATLAS = "atlas";
const BIRCH = "birch";
const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const ALPHA_TASK = "Alpha lantern task";
const BETA_TASK = "Beta lantern task";
const ALPHA_MESSAGE = "alpha lantern message";
const BETA_MESSAGE = "beta lantern message";

/** Signs in, makes Alpha and Beta, and puts `atlas` in Alpha and `birch` in Beta; returns the workspace ids by name. */
async function twoWorkspaces(page: Page, email: string) {
  await signInWithWorkspace(page, email, ALPHA);
  await page.goto("/workspaces");
  await newWorkspace(page, BETA);
  await page.goto("/agents");
  await makeAgent(page, ALPHA, ATLAS);
  await makeAgent(page, BETA, BIRCH);
  return workspaceIds(page);
}

/** Chooses a workspace in the side bar's menu, whatever the menu names now. */
async function chooseWorkspace(page: Page, name: string) {
  await page.getByRole("button", { name: /^Workspace: / }).click();
  await page.getByRole("menuitemradio", { name }).click();
  // While it is open the menu hides the rest of the page from screen readers; wait until it is gone.
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** The side bar's own navigation; pages have others of their own. */
const sideNav = (page: Page) => page.getByRole("complementary", { name: "Side bar" }).getByRole("navigation", { name: "Navigation" });

/** Follows one of the side bar's places, by its exact name. */
async function navTo(page: Page, name: string) {
  await sideNav(page).getByRole("link", { name, exact: true }).click();
}

/** The side bar's "Needs you" group. */
function needsYou(page: Page) {
  return sideNav(page)
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Needs you" }) });
}

/** The overview of `name`: its heading and `shown`'s node, with `hidden`'s node absent. */
async function overviewOf(page: Page, name: string, shown: string, hidden: string) {
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(`^${shown}, `) })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(`^${hidden}, `) })).toHaveCount(0);
  await accessible(page);
}

/** The Insights list for one workspace: `shown`'s message, with `hidden`'s message absent. */
async function insightsOf(page: Page, shown: string, hidden: string) {
  await expect(page.getByRole("listitem").filter({ hasText: shown }).filter({ hasText: "Message" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: hidden })).toHaveCount(0);
  await accessible(page);
}

/** The tasks in the board's Waiting group. */
const waitingTasks = (page: Page) => page.getByTestId("group-waiting").getByTestId("task");

/** The Waiting group of one workspace's board: `shown`'s task, with `hidden`'s task absent. */
async function tasksOf(page: Page, shown: string, hidden: string) {
  const waiting = waitingTasks(page);
  await expect(waiting.filter({ hasText: shown })).toBeVisible();
  await expect(waiting.filter({ hasText: hidden })).toHaveCount(0);
  await accessible(page);
}

/** All workspaces: both tasks on the board and both messages in Insights. */
async function allWorkspaces(page: Page) {
  await page.goto("/tasks");
  await expect(waitingTasks(page).filter({ hasText: ALPHA_TASK })).toBeVisible();
  await expect(waitingTasks(page).filter({ hasText: BETA_TASK })).toBeVisible();
  await accessible(page);
  await page.goto("/insights");
  await expect(page.getByRole("listitem").filter({ hasText: ALPHA_MESSAGE }).filter({ hasText: "Message" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: BETA_MESSAGE }).filter({ hasText: "Message" })).toBeVisible();
  await accessible(page);
}

test("the menu's choice carries through Overview, Tasks and Insights, survives a reload, and All workspaces shows both", async ({ page }) => {
  const ids = await twoWorkspaces(page, "wf-menu@example.com");
  await seedTask(page, ALPHA, ALPHA_TASK);
  await seedTask(page, BETA, BETA_TASK);
  await writeAsYourself(page, ATLAS, ALPHA_MESSAGE);
  await writeAsYourself(page, BIRCH, BETA_MESSAGE);

  await chooseWorkspace(page, ALPHA);
  await expect(page).toHaveURL(`/?workspace=${ids[ALPHA]}`);
  await overviewOf(page, ALPHA, ATLAS, BIRCH);

  await navTo(page, "Insights");
  await expect(page).toHaveURL(`/insights?workspace=${ids[ALPHA]}`);
  await insightsOf(page, ALPHA_MESSAGE, BETA_MESSAGE);

  await navTo(page, "Tasks");
  await expect(page).toHaveURL(`/tasks?workspace=${ids[ALPHA]}`);
  await tasksOf(page, ALPHA_TASK, BETA_TASK);
  await page.reload();
  await expect(page).toHaveURL(`/tasks?workspace=${ids[ALPHA]}`);
  await tasksOf(page, ALPHA_TASK, BETA_TASK);

  await chooseWorkspace(page, BETA);
  await expect(page).toHaveURL(`/tasks?workspace=${ids[BETA]}`);
  await tasksOf(page, BETA_TASK, ALPHA_TASK);
  await navTo(page, "Overview");
  await overviewOf(page, BETA, BIRCH, ATLAS);

  await chooseWorkspace(page, "All workspaces");
  await expect(page).toHaveURL(/\/workspaces$/);
  await allWorkspaces(page);
});

test("two browsers each keep the workspace their address names, after a reload", async ({ browser }) => {
  const first = await browser.newContext({ locale: "en-US" });
  const second = await browser.newContext({ locale: "en-US" });
  try {
    const page = await first.newPage();
    const ids = await twoWorkspaces(page, "wf-tabs@example.com");
    await page.goto(`/?workspace=${ids[ALPHA]}`);
    await expect(page.getByRole("heading", { level: 1, name: ALPHA })).toBeVisible();
    await accessible(page);

    const other = await second.newPage();
    await other.goto(`/api/test/sign-in?email=${encodeURIComponent("wf-tabs@example.com")}&next=/`);
    await other.goto(`/?workspace=${ids[BETA]}`);
    await expect(other.getByRole("heading", { level: 1, name: BETA })).toBeVisible();
    await accessible(other);

    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: ALPHA })).toBeVisible();
    await expect(page.getByRole("button", { name: `Workspace: ${ALPHA}` })).toBeVisible();
    await other.reload();
    await expect(other.getByRole("heading", { level: 1, name: BETA })).toBeVisible();
    await expect(other.getByRole("button", { name: `Workspace: ${BETA}` })).toBeVisible();
  } finally {
    await first.close();
    await second.close();
  }
});

test("Needs you still lists the waiting session when another workspace is chosen", async ({ page, baseURL }) => {
  await twoWorkspaces(page, "wf-needs@example.com");
  const st = await connectDrivenStation(page, baseURL!, "birch-box");
  await bindSession(page, BIRCH, "birch-box", SESSION);
  expect((await st.sendSnapshot(fixture("snapshot-driven.json"))).status).toBe(204);

  await chooseWorkspace(page, ALPHA);
  await expect(needsYou(page).getByRole("link", { name: /Fix the flaky login test/ })).toContainText("waits");
  await expect(
    sideNav(page)
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Working" }) }),
  ).toHaveCount(0);
  await accessible(page);
  await st.disconnect();
});

test("the Overview's send box adds a task to the chosen workspace and a message to its agent", async ({ page }) => {
  const ids = await twoWorkspaces(page, "wf-send@example.com");
  await page.goto(`/?workspace=${ids[ALPHA]}`);
  await expect(page.getByRole("heading", { level: 1, name: ALPHA })).toBeVisible();

  const box = page.getByRole("textbox", { name: /Send something to Alpha/ });
  await expect(box).toBeVisible();
  await expect(page.getByText("This will be a task.")).toBeVisible();
  await box.fill(ALPHA_TASK);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Task added." })).toBeVisible();
  await accessible(page);

  await page.goto(`/tasks?workspace=${ids[ALPHA]}`);
  await expect(page.getByTestId("group-waiting").getByTestId("task").filter({ hasText: ALPHA_TASK })).toBeVisible();
  await accessible(page);

  await page.goto(`/?workspace=${ids[ALPHA]}`);
  await page.getByLabel("To", { exact: true }).selectOption({ label: ATLAS });
  await expect(page.getByText(`This will be a message to ${ATLAS}.`)).toBeVisible();
  await page.getByRole("textbox", { name: /Send something to Alpha/ }).fill(ALPHA_MESSAGE);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Message sent." })).toBeVisible();
  await expect(page.getByTestId("log-row").filter({ hasText: ALPHA_MESSAGE })).toContainText(ATLAS);
  await accessible(page);
});

test("Settings puts an agent into a second workspace and takes it out again", async ({ page }) => {
  await twoWorkspaces(page, "wf-settings@example.com");
  await page.goto("/workspaces");
  await page.getByTestId("workspaces").getByRole("link", { name: BETA }).click();
  await page.getByTestId("inspector").getByRole("link", { name: "Settings" }).click();
  await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Members" }).click();
  await expect(page).toHaveURL(/\?part=members$/);
  await expect(page.getByRole("heading", { name: "Agents in this workspace" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: BIRCH })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: ATLAS })).toHaveCount(0);
  await accessible(page);

  await page.getByLabel("Add an agent").selectOption({ label: ATLAS });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Added." })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: ATLAS })).toContainText(`also in ${ALPHA}`);
  await accessible(page);

  await page.getByRole("listitem").filter({ hasText: ATLAS }).getByRole("button", { name: "Take out", exact: true }).click();
  await expect(page.getByTestId("toast").filter({ hasText: "Removed." })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: ATLAS })).toHaveCount(0);
  await expect(page.getByRole("listitem").filter({ hasText: BIRCH })).toBeVisible();
  await accessible(page);
});
