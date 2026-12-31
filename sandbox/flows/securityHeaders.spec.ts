import { ROUTES } from "../../features/monitoring/routes.ts";
import { COLLECTOR_URL } from "../reportsCollector.ts";
import { expect, test, type APIResponse } from "./test.ts";

/**
 * SEC-01: the security headers on real answers from a built app, and that the
 * browser obeys them. Development mode sends no policy, because React needs eval
 * there. Every other flow fails too if the policy blocks something it needs.
 */

const MODE = process.env.SANDBOX_MODE ?? "development";
const REPORTS = process.env.SANDBOX_REPORTS === "yes";

const APP = "http://127.0.0.1:3100";
const SUPABASE = "http://127.0.0.1:54321";
/** Nothing listens here, and it's still on this machine. */
const ELSEWHERE = "http://127.0.0.1:3999/";

const EVERYWHERE = {
  "strict-transport-security": "max-age=63072000",
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
};
const POLICY = "content-security-policy";

/** The policy, once every header is there exactly once. A second policy would apply as well. */
function policyOf(response: APIResponse, address: string): string {
  const sent = (name: string) =>
    response.headersArray().filter((header) => header.name.toLowerCase() === name).map(({ value }) => value);

  for (const [name, value] of Object.entries(EVERYWHERE)) {
    expect(sent(name), `${name} on ${address}`).toEqual([value]);
  }
  const policies = sent(POLICY);
  expect(policies, `policies on ${address}`).toHaveLength(1);
  expect(policies[0], address).toContain("frame-ancestors 'none'");
  return policies[0];
}

function nonceOf(policy: string): string {
  const nonce = /script-src 'self' 'nonce-([^']+)';/.exec(policy)?.[1];
  expect(nonce, `a nonce in ${policy}`).toBeTruthy();
  return nonce ?? "";
}

/** Next's inline scripts have to run, so each script tag needs this answer's own nonce. */
async function expectNonceOnEveryScript(response: APIResponse, address: string): Promise<void> {
  const nonce = nonceOf(policyOf(response, address));
  const tags = (await response.text()).match(/<script\b[^>]*>/g) ?? [];
  expect(tags.length, `scripts on ${address}`).toBeGreaterThan(0);
  for (const tag of tags) expect(tag, address).toContain(`nonce="${nonce}"`);
}

test.beforeEach(() => {
  test.skip(MODE !== "production", "Development mode sends no policy.");
});

test("SEC-01 every screen, redirect, file and unknown address has the security headers", async ({
  page,
}) => {
  const get = (address: string) => page.request.get(`${APP}${address}`, { maxRedirects: 0 });

  // A pattern such as /[...path] isn't an address. /no-such-page, below, is one it takes.
  for (const route of ROUTES.filter((route) => !route.includes("["))) {
    const response = await get(route);
    nonceOf(policyOf(response, route));
    // Logged in already, so the log-in pages answer with a redirect.
    if (route.startsWith("/login")) expect(response.status(), route).toBe(307);
  }

  const unknown = await get("/no-such-page");
  expect(unknown.status()).toBe(404);
  await expectNonceOnEveryScript(unknown, "/no-such-page");

  const home = await (await get("/overview")).text();
  const script = /src="(\/_next\/static\/[^"]+\.js)[^"]*"/.exec(home)?.[1];
  expect(script, "a script file on the Overview").toBeTruthy();
  for (const file of [script ?? "", "/favicon.ico"]) {
    expect(policyOf(await get(file), file)).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    );
  }
});

test("SEC-01 each page load has a nonce of its own, on every script", async ({ page }) => {
  const [first, second] = [await page.request.get(`${APP}/overview`), await page.request.get(`${APP}/overview`)];

  await expectNonceOnEveryScript(first, "/overview");
  await expectNonceOnEveryScript(second, "/overview");
  expect(nonceOf(policyOf(first, "/overview"))).not.toBe(nonceOf(policyOf(second, "/overview")));
});

test("SEC-01 the browser refuses a script and an address the policy doesn't name", async ({
  page,
  blocked,
}) => {
  const response = await page.goto("/overview");
  const policy = (await response?.allHeaders())?.[POLICY] ?? "";
  const allowed = ["'self'", SUPABASE, ...(REPORTS ? [new URL(COLLECTOR_URL).origin] : [])];
  expect(policy).toContain(`; connect-src ${allowed.join(" ")}; `);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(blocked, "nothing is blocked before the attempts below").toEqual([]);

  const ran = await page.evaluate(() => {
    const script = document.createElement("script");
    script.textContent = "window.injected = true;";
    document.head.append(script);
    return "injected" in window;
  });
  expect(ran, "a script with no nonce ran").toBe(false);
  await expect.poll(() => blocked.join()).toContain("script-src");

  const sent = await page.evaluate(
    (address) => fetch(address, { mode: "no-cors" }).then(() => "sent", () => "refused"),
    ELSEWHERE,
  );
  expect(sent).toBe("refused");
  await expect.poll(() => blocked.join()).toContain("connect-src");

  // Both were on purpose, and nothing else was blocked.
  expect(blocked).toHaveLength(2);
  blocked.length = 0;
});

test.describe("logged out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("SEC-01 Log In has the headers, and a nonce on every script", async ({ page }) => {
    const response = await page.request.get(`${APP}/login`, { maxRedirects: 0 });

    expect(response.status()).toBe(200);
    await expectNonceOnEveryScript(response, "/login");
  });
});
