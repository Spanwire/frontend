// The Insights page on a phone (#104, with #102's drawer): the chosen row opens the Details drawer over the list, its address keeping the
// search and the choice; Close puts the drawer away and the list back, filters and all; and the page is never wider than the screen,
// before the drawer or after it.
import { expect, test } from "./fixtures";
import { overflow, seedInsights } from "./seed";

const WORD = "pebble";
/** The message's text, as seedInsights writes it. */
const TEXT = `the ${WORD} needs a second look`;

test("on a phone the chosen row opens the Details drawer, and Close goes back to the list", async ({ page }) => {
  await seedInsights(page, { email: "tess@example.com", workspace: "Alcove", agent: "finch", word: WORD });
  await page.goto(`/insights?q=${WORD}`);
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows).toHaveCount(3);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await rows.filter({ hasText: "Message" }).getByRole("link").tap();
  const drawer = page.getByRole("dialog", { name: "Details" });
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText(TEXT);
  await expect(page).toHaveURL(new RegExp(`/insights\\?q=${WORD}&id=[\\w-]+`));
  // The drawer slides in from the right edge: it sticks out until it has arrived.
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(1);
  await drawer.getByRole("button", { name: "Close" }).tap();
  await expect(drawer).toBeHidden();
  await expect(page).not.toHaveURL(/id=/);
  await expect(rows).toHaveCount(3);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
});
