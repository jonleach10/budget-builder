import { defineConfig, devices } from "@playwright/test";
import { APP_URL } from "./guard.ts";
import { sessionFile, signInNameFrom } from "./users.ts";

/** A shot runs as the user SANDBOX_AS names, and flows as the fake owner. */
const SHOT_SESSION = sessionFile(
  signInNameFrom(process.env.SANDBOX_AS ? ["--as", process.env.SANDBOX_AS] : []),
);

/** Set by sandbox:shard, which reads the report, and in ci.yml. Keeps a picture of each failure. */
const REPORTED = process.env.SANDBOX_REPORT === "yes";

const signedIn = (device: keyof typeof devices, session: string) => ({
  dependencies: ["sign-in"],
  use: { ...devices[device], storageState: session },
});

export default defineConfig({
  testDir: ".",
  outputDir: ".results",
  workers: 1,
  reporter: REPORTED ? [["line"], ["json", { outputFile: ".results/report.json" }]] : "line",
  timeout: 60_000,
  use: { baseURL: APP_URL, screenshot: REPORTED ? "only-on-failure" : "off" },
  projects: [
    { name: "seed", testMatch: "seed.setup.ts" },
    {
      name: "restore",
      testMatch: "restore.check.ts",
      use: { ...devices["Desktop Safari"] },
    },
    {
      name: "sign-in",
      testMatch: "signIn.setup.ts",
      use: { ...devices["Desktop Safari"] },
    },
    {
      name: "shot-desktop",
      testMatch: "shot.spec.ts",
      ...signedIn("Desktop Safari", SHOT_SESSION),
    },
    {
      name: "shot-phone",
      testMatch: "shot.spec.ts",
      ...signedIn("iPhone 15", SHOT_SESSION),
    },
    {
      name: "flows",
      testMatch: "flows/*.spec.ts",
      ...signedIn("Desktop Safari", sessionFile("owner")),
    },
  ],
});
