// The Insights search (#104): one search finds the message, the task and the journal entry that hold the word, each once, and the kind
// filter keeps through a reload; the workspace in the address (WEB #123: chosen in the side bar's menu, the page has no choice of its
// own) narrows the search and leaving it widens it back; a task's details open its page and a message's the conversation; somebody else
// finds nothing; and the list, the open details and the nothing-found state are accessible.
import { expect, test, type Page } from "./fixtures";
import { accessible, seedInsights, signInWithWorkspace } from "./seed";

/** The page's search box. */
const SEARCH = "Search insights";

/** The list's rows in the page's main part. */
const rows = (page: Page) => page.getByRole("main").getByRole("listitem");

/** Goes to the Insights page, searches `word`, and waits for the address to keep it. */
async function search(page: Page, word: string) {
  await page.getByRole("navigation").getByRole("link", { name: "Insights" }).click();
  await expect(page.getByRole("heading", { name: "Insights", level: 1 })).toBeVisible();
  await page.getByRole("searchbox", { name: SEARCH }).fill(word);
  await page.getByRole("searchbox", { name: SEARCH }).press("Enter");
  await expect(page).toHaveURL(new RegExp(`/insights\\?q=${word}`));
}

test("one search finds the message, the task and the journal entry each once, and the kind filter keeps through a reload", async ({ page }) => {
  await seedInsights(page, { email: "nova@example.com", workspace: "Kiln", agent: "scribe", word: "kettle" });
  await search(page, "kettle");
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).filter({ hasText: "Message" })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: "Task" })).toHaveCount(1);
  await expect(rows(page).filter({ hasText: "Journal" })).toHaveCount(1);

  await page.getByRole("navigation", { name: "Kind" }).getByRole("link", { name: "Tasks" }).click();
  await expect(page).toHaveURL(/kind=task/);
  await expect(rows(page)).toHaveCount(1);
  await page.reload();
  await expect(page).toHaveURL(/kind=task/);
  await expect(rows(page)).toHaveCount(1);
  await page.goBack();
  await expect(page).not.toHaveURL(/kind=/);
  await expect(rows(page)).toHaveCount(3);
});

test("the workspace in the address narrows the search to one workspace, chosen in the side bar's menu (WEB #123)", async ({ page }) => {
  await seedInsights(page, { email: "opal@example.com", workspace: "Atelier", agent: "quill", word: "lantern" });
  await seedInsights(page, { email: "opal@example.com", workspace: "Foundry", agent: "brass", word: "lantern" });
  await search(page, "lantern");
  await expect(rows(page)).toHaveCount(6);
  // The page has no workspace choice of its own; the side bar's menu is the one, and it writes ?workspace= in the address.
  await page.getByRole("button", { name: /^Workspace: / }).click();
  await page.getByRole("menuitemradio", { name: "Foundry" }).click();
  await expect(page).toHaveURL(/\/insights\?workspace=/);
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).filter({ hasText: "Foundry" })).toHaveCount(3);
  // A ?workspace= address still narrows the search, and without it the search widens back to every workspace.
  const workspace = new URL(page.url()).searchParams.get("workspace")!;
  await page.goto(`/insights?q=lantern&workspace=${encodeURIComponent(workspace)}`);
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).filter({ hasText: "Foundry" })).toHaveCount(3);
  await page.goto("/insights?q=lantern");
  await expect(rows(page)).toHaveCount(6);
});

test("a task's details open its page, and a message's details open the conversation", async ({ page }) => {
  await seedInsights(page, { email: "iris@example.com", workspace: "Loom", agent: "weaver", word: "compass" });
  await search(page, "compass");
  await expect(rows(page)).toHaveCount(3);
  const details = page.getByRole("complementary", { name: "Details" });
  await rows(page).filter({ hasText: "Task" }).getByRole("link").click();
  await expect(page).toHaveURL(/id=/);
  await expect(details).toContainText("Open task");
  await details.getByRole("link", { name: "Open task" }).click();
  await expect(page).toHaveURL(/\/tasks\/[\w-]+$/);
  await expect(page.getByRole("main")).toContainText("Give the compass another look");
  await page.goBack();
  await expect(details).toContainText("Open task");
  await rows(page).filter({ hasText: "Message" }).getByRole("link").click();
  await expect(details.getByRole("link", { name: "Open conversation" })).toBeVisible();
  await details.getByRole("link", { name: "Open conversation" }).click();
  await expect(page).toHaveURL(/\/messages\?with=weaver%40/);
  await expect(page.getByTestId("chat-line").filter({ hasText: "the compass needs a second look" })).toBeVisible();
});

test("somebody else finds nothing of what one person seeded", async ({ page, context, baseURL }) => {
  await seedInsights(page, { email: "rowan@example.com", workspace: "Wharf", agent: "heron", word: "harbor" });
  // It is there for the one who seeded it, so the other one's empty list says something.
  await search(page, "harbor");
  await expect(rows(page)).toHaveCount(3);
  // A second person with a workspace of their own, in a browser context of its own, as the contrast spec signs out.
  const out = await context.browser()!.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  const other = await out.newPage();
  await signInWithWorkspace(other, "marge@example.com", "Pantry");
  await other.goto("/insights?q=harbor");
  await expect(other.getByText("Nothing matches.")).toBeVisible();
  await out.close();
});

test("the list, the open details and the nothing-found state have no accessibility violations", async ({ page }) => {
  await seedInsights(page, { email: "wren@example.com", workspace: "Nook", agent: "moss", word: "meadow" });
  await search(page, "meadow");
  await expect(rows(page)).toHaveCount(3);
  await accessible(page);
  await rows(page).filter({ hasText: "Task" }).getByRole("link").click();
  await expect(page.getByTestId("inspector")).toBeVisible();
  await accessible(page, "[data-testid=inspector]");
  await page.goBack();
  await page.getByRole("searchbox", { name: SEARCH }).fill("nothinghere");
  await page.getByRole("searchbox", { name: SEARCH }).press("Enter");
  await expect(page.getByText("Nothing matches.")).toBeVisible();
  await accessible(page);
});
