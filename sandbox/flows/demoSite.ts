import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { BASE_PATH } from "../../features/demo/settings.ts";
import { test, type Page } from "./test.ts";

/**
 * The built demo on a site of its own, for the flows that open it. The demo is files only,
 * so the browser is answered from them, and nothing else may be asked for.
 */

export const BUILT = "demo/out";

/** No server listens here. The browser takes it for a safe address, as the portfolio's site is. */
const SITE = "http://localhost:3199";

/** The demo is a folder on that site, so an address outside the folder isn't the demo's. */
export const DEMO = `${SITE}${BASE_PATH}`;

/** The page of the site that shows the demo in a frame. */
export const AROUND = `${SITE}/budget-builder`;

/** Builds the files, before the first test of a flow file that opens the demo. */
export function buildDemo(): void {
  test.setTimeout(180_000);
  execFileSync("npm", ["run", "demo:build"], { stdio: "pipe" });
}

/**
 * As the site finds the file for an address: /budget is budget.html. For the way back to the
 * first screen, Next asks for a file beside the folder, so the site keeps a copy of index.txt there.
 */
export function fileFor(address: string): string | undefined {
  if (address === `${BASE_PATH}.txt`) return join(BUILT, "index.txt");
  if (address !== BASE_PATH && !address.startsWith(`${BASE_PATH}/`)) return undefined;
  const path = join(BUILT, decodeURIComponent(address.slice(BASE_PATH.length)));
  return [path, `${path}.html`, join(path, "index.html")].find(
    (option) => existsSync(option) && statSync(option).isFile(),
  );
}

/**
 * Gives the demo's files to the page, and lists anything it asks for elsewhere and every
 * error, a script that the page's policy refuses included. `around` is the page at AROUND.
 */
export async function serveDemo(page: Page, around?: string): Promise<string[]> {
  // The sample data goes by the month, so a day of its own keeps every count the same. No zone: it's noon where the browser is.
  await page.clock.setFixedTime(new Date("2027-01-15T12:00:00"));
  const wrong: string[] = [];
  page.on("pageerror", (error) => wrong.push(error.message));
  page.on("console", (message) => message.type() === "error" && wrong.push(message.text()));
  // Some screens write the address themselves, which asks for no file. A reload would.
  page.on("framenavigated", (frame) => {
    const { origin, pathname, href } = new URL(frame.url());
    if (origin === SITE && href !== AROUND && fileFor(pathname) === undefined) wrong.push(`moved to ${href}`);
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (around !== undefined && url.href === AROUND) return route.fulfill({ contentType: "text/html", body: around });
    const file = url.origin === SITE ? fileFor(url.pathname) : undefined;
    if (file !== undefined) return route.fulfill({ path: file });
    wrong.push(url.href);
    return url.origin === SITE ? route.fulfill({ status: 404 }) : route.abort();
  });
  return wrong;
}
