// The workspace chosen once (#121): a first visit to the start page stays on it and shows the first workspace.
import { expect, test } from "./fixtures";
import { signInWithWorkspace } from "./seed";

test("a first visit to the start page stays there and names the workspace", async ({ page }) => {
  await signInWithWorkspace(page, "vera@example.com", "Harbor");
  await page.evaluate(() => localStorage.removeItem("spanwire.workspace"));
  await page.goto("/");
  await expect(page.getByRole("main").getByText("Harbor").first()).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
