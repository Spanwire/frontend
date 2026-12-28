// The workspace-first pages on a phone (WEB #127, part of #119): Overview, Tasks, Insights and a workspace's Settings page are each
// exactly as wide as the screen — document and main alike — and accessible.
import { expect, test, type Page } from "./fixtures";
import { accessible, makeAgent, signInWithWorkspace, workspaceIds, writeAsYourself } from "./seed";

/** Signs in with one workspace and one agent in it, and writes one message to the agent. */
async function phoneSetup(page: Page, email: string) {
  await signInWithWorkspace(page, email, "Pocket");
  await page.goto("/agents");
  await makeAgent(page, "Pocket", "wren");
  await writeAsYourself(page, "wren", "pocket lantern message");
}

/** Whether the document and `main` are both exactly as wide as the screen. */
async function fitsScreen(page: Page) {
  await expect
    .poll(async () =>
      page.evaluate(() => ({
        document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        main: (document.querySelector("main") as HTMLElement).scrollWidth - (document.querySelector("main") as HTMLElement).clientWidth,
      })),
    )
    .toEqual({ document: 0, main: 0 });
}

test("the Overview fits the screen and is accessible", async ({ page }) => {
  await phoneSetup(page, "wf-phone-overview@example.com");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Pocket" })).toBeVisible();
  await fitsScreen(page);
  await accessible(page);
});

test("Tasks fits the screen and is accessible", async ({ page }) => {
  await phoneSetup(page, "wf-phone-tasks@example.com");
  await page.goto("/tasks");
  await expect(page.getByRole("heading", { name: "Tasks", level: 1 })).toBeVisible();
  await fitsScreen(page);
  await accessible(page);
});

test("Insights fits the screen and is accessible", async ({ page }) => {
  await phoneSetup(page, "wf-phone-insights@example.com");
  await page.goto("/insights");
  await expect(page.getByRole("heading", { name: "Insights", level: 1 })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "pocket lantern message" }).filter({ hasText: "Message" })).toBeVisible();
  await fitsScreen(page);
  await accessible(page);
});

test("a workspace's Settings page fits the screen and is accessible", async ({ page }) => {
  await phoneSetup(page, "wf-phone-settings@example.com");
  const id = (await workspaceIds(page))["Pocket"]!;
  await page.goto(`/workspaces/${id}/settings?part=members`);
  await expect(page.getByRole("heading", { name: "Agents in this workspace" })).toBeVisible();
  await fitsScreen(page);
  await accessible(page);
});
