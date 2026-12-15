import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const TESTS = "**/*.test.ts";
const NOT_TESTS = [".claude/**", "node_modules/**", ".next/**"];

/** Folders no test lives in, left out of the search for test files. */
const SKIPPED_FOLDERS = /(^|\/)(node_modules|\.claude|\.next|\.git)$/;

/**
 * Test files that mock a module. A mock only holds in a file that loads its
 * own modules, so these keep Vitest's isolation. Found by reading the files,
 * so a new test that mocks lands here without a list to keep.
 */
const MOCKING_TESTS = globSync(TESTS, {
  exclude: (path) => SKIPPED_FOLDERS.test(String(path)),
}).filter((file) => /\bvi\.(mock|doMock)\(/.test(readFileSync(file, "utf8")));

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  // Each project names its own files, because a project's lists add to the
  // root's rather than replace them.
  test: {
    projects: [
      {
        extends: true,
        test: { name: "isolated", include: MOCKING_TESTS, exclude: NOT_TESTS },
      },
      {
        // Every other test file shares its worker's modules with the files
        // before it, which saves starting a worker and loading the app's
        // modules again for each file. None of these files mocks a module,
        // and each one restores the timers, globals and spies it changes.
        extends: true,
        test: {
          name: "shared",
          include: [TESTS],
          exclude: [...NOT_TESTS, ...MOCKING_TESTS],
          isolate: false,
        },
      },
    ],
  },
});
