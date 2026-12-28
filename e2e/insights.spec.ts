// The Insights page (#100): the message a person just wrote is there; more pages come with Show more, which keeps what is listed when it
// fails and moves the focus to the first new row at the end; an unreachable hub is said, and Try again asks again. The chosen row (#102)
// is read in full beside the list, its address keeping the search, and going back drops the choice but not the filters.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures";
import { seedMessage } from "./seed";

const TEXT = "the price is rounded twice";
/** The search's words as the address keeps them, escaped for the URL's regex. */
const Q = "the\\+price\\+is\\+rounded\\+twice";
/** The page's search box. */
const SEARCH = "Search insights";

/** A made-up task as the search gives it. */
const found = (n: number) => ({
  kind: "task",
  id: `00000000-0000-4000-8000-00000000000${n}`,
  time: `2026-12-2${6 - n}T12:00:00Z`,
  workspace: { id: "w", name: "Shop" },
  agent: { id: "a", name: "api-builder", person: "ana" },
  to: [],
  what: `Made-up task ${n}`,
  what_cut: false,
  why: null,
  against: null,
  state: "done",
  result: null,
  result_cut: false,
  ended: null,
  path: `/tasks/${n}`,
});

/** Lets the page's own asks be answered by `answers`, one after the other; the side bar's question (limit 1) still goes to the hub. */
async function answer(page: Page, answers: { status: number; json: object }[]) {
  await page.route(/\/api\/v1\/search\?limit=50/, route => route.fulfill(answers.shift() ?? { status: 500, json: {} }));
}

test("Insights lists what happened, a page at a time", async ({ page }) => {
  await seedMessage(page, { email: "ines@example.com", workspace: "Insights", agent: "lead", text: TEXT });
  await page.getByRole("navigation").getByRole("link", { name: "Insights" }).click();
  await expect(page.getByRole("heading", { name: "Insights", level: 1 })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: TEXT }).filter({ hasText: "Message" })).toContainText("to lead");
  const a11y = await new AxeBuilder({ page }).include("main").analyze();
  expect(a11y.violations.map(v => v.id)).toEqual([]);

  await answer(page, [
    { status: 500, json: {} },
    { status: 200, json: { items: [found(1)], next: "one" } },
    { status: 500, json: {} },
    { status: 200, json: { items: [found(2)], next: null } },
  ]);
  await page.reload();
  await expect(page.getByText("Spanwire can't be reached right now.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: "Made-up task 1" })).toBeVisible();

  const more = page.getByRole("button", { name: "Show more" });
  await more.click();
  await expect(page.getByRole("alert")).toContainText("More didn't load.");
  await expect(page.getByRole("link", { name: "Made-up task 1" })).toBeVisible();
  await more.click();
  await expect(page.getByRole("listitem").filter({ hasText: "Made-up task 2" })).toBeFocused();
  await expect(more).toBeHidden();
});

test("Insights can be searched and filtered by kind, kept in the address", async ({ page }) => {
  await seedMessage(page, { email: "frida@example.com", workspace: "Bakery", agent: "lead", text: TEXT });
  await page.getByRole("navigation").getByRole("link", { name: "Insights" }).click();
  await expect(page.getByRole("heading", { name: "Insights", level: 1 })).toBeVisible();
  await page.getByRole("searchbox", { name: SEARCH }).fill(TEXT);
  await page.getByRole("searchbox", { name: SEARCH }).press("Enter");
  await expect(page).toHaveURL(new RegExp(`/insights\\?q=${Q}`));
  await expect(page.getByRole("listitem").filter({ hasText: TEXT }).filter({ hasText: "Message" })).toBeVisible();
  await page.getByRole("navigation", { name: "Kind" }).getByRole("link", { name: "Tasks" }).click();
  await expect(page).toHaveURL(new RegExp(`/insights\\?q=${Q}&kind=task`));
  await expect(page.getByText("Nothing matches.")).toBeVisible();
  await page.getByRole("link", { name: "Clear all filters" }).click();
  await expect(page).toHaveURL(/\/insights$/);
  await expect(page.getByRole("listitem").filter({ hasText: TEXT }).filter({ hasText: "Message" })).toBeVisible();
});

test("an insight can be read in full beside the list, and going back keeps the search", async ({ page }) => {
  await seedMessage(page, { email: "kai@example.com", workspace: "Reading", agent: "lead", text: TEXT });
  await page.getByRole("navigation").getByRole("link", { name: "Insights" }).click();
  await expect(page.getByRole("heading", { name: "Insights", level: 1 })).toBeVisible();
  await page.getByRole("searchbox", { name: SEARCH }).fill(TEXT);
  await page.getByRole("searchbox", { name: SEARCH }).press("Enter");
  await expect(page).toHaveURL(new RegExp(`/insights\\?q=${Q}$`));
  await page.getByRole("link", { name: TEXT }).click();
  await expect(page).toHaveURL(new RegExp(`/insights\\?q=${Q}&id=[\\w-]+`));
  const details = page.getByRole("complementary", { name: "Details" });
  await expect(details).toContainText(TEXT);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/insights\\?q=${Q}$`));
  await expect(details).toContainText("Select a row to see it here.");
  await expect(page.getByRole("link", { name: TEXT })).toBeFocused();
});

test("a workspace's Insights tab leads to the Insights page for that workspace", async ({ page }) => {
  await seedMessage(page, { email: "ines2@example.com", workspace: "Bakery", agent: "lead", text: TEXT });
  const r = await page.request.get("/api/v1/workspaces", { headers: { "x-spanwire-page": "1" } });
  expect(r.status()).toBe(200);
  const { workspaces } = (await r.json()) as { workspaces: { id: string }[] };
  await page.goto("/");
  await page.getByRole("tab", { name: "Insights" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: TEXT }).filter({ hasText: "Message" })).toBeVisible();
  // On a phone the tabs wrap, and the page stays as wide as the screen.
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.getByRole("main").evaluate(m => m.scrollWidth - m.clientWidth)).toBe(0);
  await page.getByRole("link", { name: "Open in Insights" }).click();
  await expect(page).toHaveURL(`/insights?workspace=${workspaces[0]!.id}`);
  await expect(page.getByRole("listitem").filter({ hasText: TEXT }).filter({ hasText: "Message" })).toBeVisible();
});
