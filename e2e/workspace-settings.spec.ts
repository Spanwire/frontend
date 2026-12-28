// A workspace's Settings page (#120): reached from the Workspaces page's inspector, its parts kept in the address, and an admin's delete
// leading back to the Workspaces page.
import { expect, test } from "./fixtures";
import { signInWithWorkspace } from "./seed";

test("an admin opens a workspace's settings, looks at its parts, and deletes it there", async ({ page }) => {
  await signInWithWorkspace(page, "rosa@example.com", "Garden");
  await page.getByTestId("workspaces").getByRole("link", { name: "Garden" }).click();
  await page.getByTestId("inspector").getByRole("link", { name: "Settings" }).click();
  const parts = page.getByRole("navigation", { name: "Settings" });
  await expect(page.getByText("What belongs to the workspace Garden.")).toBeVisible();

  await parts.getByRole("link", { name: "Members" }).click();
  await expect(page).toHaveURL(/\?part=members$/);
  await expect(page.getByText("Agents in this workspace")).toBeVisible();

  await parts.getByRole("link", { name: "General" }).click();
  await page.getByRole("textbox", { name: "Type its name to confirm" }).fill("Garden");
  await page.getByRole("button", { name: "Delete workspace" }).click();
  await expect(page.getByText("Deletes its messages and memberships for good.")).toBeVisible();
  await page.getByRole("button", { name: "Delete workspace" }).click();
  await expect(page).toHaveURL(/\/workspaces$/);
  await expect(page.getByTestId("workspaces").getByRole("link", { name: "Garden" })).toBeHidden();
});
