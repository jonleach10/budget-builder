import { monthsAgo } from "./ownerRows.ts";
import { expect, test, type Locator, type Page } from "./test.ts";

/**
 * TXN-03. In a low window, such as a laptop's with the browser's bars, a long dialog scrolls.
 * Its buttons stay in view, so nobody has to find out that it does.
 */

const LOW = { width: 1280, height: 560 };

/** On a Mac, Safari takes Tab alone to fields only, and Option with it to buttons too. */
const TAB = process.platform === "darwin" ? "Alt+Tab" : "Tab";

async function openEdit(page: Page, height = LOW.height): Promise<Locator> {
  await page.setViewportSize({ ...LOW, height });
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

test("TXN-03 Tab never leads to a control of Edit Row that's behind the buttons", async ({ page }) => {
  // At 560 no control happens to end up there, also without the dialog's scroll margin.
  const dialog = await openEdit(page, 660);
  const focused = dialog.locator(":focus");
  const reached = new Set<string>();
  for (let press = 1; press <= 12; press += 1) {
    await page.keyboard.press(TAB);
    const id = await focused.evaluate((one) => one.id || one.textContent || one.tagName);
    reached.add(id);
    expect(await isOnTop(focused), `${id}, after ${press} presses`).toBe(true);
  }
  expect(reached.size, [...reached].join(", ")).toBeGreaterThan(4);
});

test("TXN-03 a failed save says why in a low window, without scrolling to it", async ({ page, context }) => {
  const dialog = await openEdit(page);
  await context.setOffline(true);
  await dialog.getByRole("button", { name: "Save Row" }).click();
  const why = dialog.getByText("can't be reached");
  await expect(why).toBeVisible();
  await context.setOffline(false);
  await expect(why).toBeInViewport({ ratio: 1 });
  expect(await isOnTop(why), "not behind the buttons").toBe(true);
});
