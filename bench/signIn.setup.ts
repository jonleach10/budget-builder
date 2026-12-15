import { test as setup } from "@playwright/test";
import { signInThroughPages } from "../sandbox/signIn.ts";
import { OWNER } from "../sandbox/users.ts";
import { BENCH_SESSION_FILE } from "./session.ts";

/** The fake owner signs in through the real pages, with a real TOTP code, as the sandbox's flows do. */
setup("the fake owner signs in for the benchmark", async ({ page }) => {
  await signInThroughPages(page, OWNER);
  await page.context().storageState({ path: BENCH_SESSION_FILE });
});
