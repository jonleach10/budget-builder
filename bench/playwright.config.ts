import { defineConfig, devices } from "@playwright/test";

/**
 * The benchmark's browser runs. bench/cli.ts starts them, after it has seeded
 * the sandbox and started production mode, so don't run this config by hand.
 * WebKit, as Desktop Safari, like the sandbox's flows and the owner's browser.
 */
export default defineConfig({
  testDir: ".",
  // Playwright empties this folder at the start of each run.
  outputDir: ".playwright",
  workers: 1,
  reporter: "line",
  // Each section is one long test. Its steps set their own limits too.
  timeout: 3 * 60 * 60 * 1000,
  use: { baseURL: "http://127.0.0.1:3100" },
  projects: [
    {
      name: "bench-sign-in",
      testMatch: "signIn.setup.ts",
      use: { ...devices["Desktop Safari"] },
    },
    {
      name: "bench",
      testMatch: "bench.spec.ts",
      dependencies: ["bench-sign-in"],
      use: { ...devices["Desktop Safari"] },
    },
  ],
});
