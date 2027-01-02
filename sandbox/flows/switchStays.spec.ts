import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { monthsAgo } from "./ownerRows.ts";
import { expect, test, type Page } from "./test.ts";

/**
 * NAV-06: the view switcher stays where it is when a view is clicked, so the next view is one
 * click away. Combined has a longer subtitle than the others, and no Save Budget button.
 */

const WINDOWS = [390, 768, 900, 1100, 1200, 1280, 1440];

/** Only on request, for a PR's Proof. */
async function picture(page: Page, name: string): Promise<void> {
  const folder = process.env.SANDBOX_SHOT_DIR;
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  // Next's dev badge floats over the page, and it isn't part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none; }" });
  await page.screenshot({ path: join(folder, `${name}.png`), animations: "disabled" });
}

for (const [name, path] of [["Overview", "/"], ["Budget", "/budget"]] as const) {
  test(`NAV-06 the view switcher on ${name} stays under the pointer`, async ({ page }) => {
    await page.goto(`${path}?month=${monthsAgo(1)}&view=us`, { waitUntil: "networkidle" });
    const views = page.getByRole("navigation", { name: "Budget view" });
    await expect(views).toBeVisible();

    for (const width of WINDOWS) {
      await page.setViewportSize({ width, height: 800 });
      const before = await views.boundingBox();
      for (const view of ["Combined", "Germany", "US"]) {
        await views.getByRole("link", { name: view, exact: true }).click();
        await expect(views.locator("[aria-current=page]")).toHaveText(view);
        expect.soft(await views.boundingBox(), `${view} at ${width}`).toEqual(before);
        if (width === 1280 && view !== "Germany") await picture(page, `nav-06-${name}-${view}`.toLowerCase());
      }
    }
  });
}
