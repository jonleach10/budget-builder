import { test as setup } from "@playwright/test";
import { signInThroughPages } from "./signIn.ts";
import { sessionFile, SIGN_IN_USERS, type SignInName, signInNameFrom } from "./users.ts";

/**
 * A shot signs in only the user it runs as, from SANDBOX_AS. Flows sign in the
 * fake owner and the US Only owner. The new owner's flow signs in by itself,
 * because a second sign-in within 30 seconds would reuse the same code.
 */
const asked = process.env.SANDBOX_AS;
const names: readonly SignInName[] = asked
  ? [signInNameFrom(["--as", asked])]
  : ["owner", "us-only-owner"];

for (const name of names) {
  setup(`${name} signs in`, async ({ page }) => {
    await signInThroughPages(page, SIGN_IN_USERS[name]);
    await page.context().storageState({ path: sessionFile(name) });
  });
}
