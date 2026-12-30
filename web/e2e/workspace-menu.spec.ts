// The workspace chosen once (#121): visiting the workspace list chooses nothing, "All workspaces" picked in the menu is remembered.
import { expect, test } from "./fixtures";
import { signInWithWorkspace } from "./seed";

test("after the workspace list the start page stays; All workspaces picked in the menu is remembered", async ({ page }) => {
  await signInWithWorkspace(page, "vera@example.com", "Harbor");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Harbor" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("button", { name: "Workspace: Harbor" }).click();
  await page.getByRole("menuitemradio", { name: "All workspaces" }).click();
  await expect(page).toHaveURL(/\/workspaces$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/workspaces$/);
});
