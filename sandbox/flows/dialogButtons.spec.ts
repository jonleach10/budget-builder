import { monthsAgo } from "./ownerRows.ts";
import { expect, test, type Locator, type Page } from "./test.ts";

/**
 * TXN-03. In a low window, such as a laptop's with the browser's bars, a long dialog scrolls.
 * Its buttons stay in view, so nobody has to find out that it does.
 */

const LOW = { width: 1280, height: 560 };

async function openEdit(page: Page): Promise<Locator> {
  await page.setViewportSize(LOW);
  await page.goto(`/transactions?month=${monthsAgo(1)}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Edit / }).first().click();
  const dialog = page.getByRole("dialog", { name: "Edit Row" });
  await expect(dialog.getByRole("button", { name: "Save Row" })).toBeVisible();
  return dialog;
}

const scrolls = (dialog: Locator) => dialog.evaluate((box) => box.scrollHeight > box.clientHeight + 40);

/** Whether a press in its middle would reach it, and not something that lies over it. */
const isOnTop = (control: Locator) =>
  control.evaluate((one) => {
    const box = one.getBoundingClientRect();
    return one.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  });

test("TXN-03 Edit Row shows its buttons in a low window, wherever it's scrolled to", async ({ page }) => {
  const dialog = await openEdit(page);
  expect(await scrolls(dialog), "the window is low enough").toBe(true);
  for (const to of [0, 120, 10_000]) {
    await dialog.evaluate((box, top) => box.scrollTo(0, top), to);
    for (const name of ["Cancel", "Save Row"]) {
      const button = dialog.getByRole("button", { name });
      await expect(button, `${name} at ${to}`).toBeInViewport({ ratio: 1 });
      expect(await isOnTop(button), `${name} at ${to}`).toBe(true);
    }
  }
});

test("TXN-03 no field of Edit Row ends up behind the buttons when it gets the focus", async ({ page }) => {
  const dialog = await openEdit(page);
  const fields = dialog.locator("input, select, button").filter({ visible: true });
  const count = await fields.count();
  expect(count).toBeGreaterThan(6);
  for (let place = 0; place < count; place += 1) {
    const field = fields.nth(place);
    if (await field.isDisabled()) continue;
    await field.focus();
    expect(await isOnTop(field), `field ${place + 1} of ${count}`).toBe(true);
  }
});
