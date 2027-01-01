import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import comments from "@eslint-community/eslint-plugin-eslint-comments/configs";
import sonarjs from "eslint-plugin-sonarjs";

// The size gate. Limits were set from the code as it stood after the Review
// inbox and Transactions screens landed (see docs/adr/0013). Code that already
// broke them is recorded in eslint-suppressions.json, so only new breaks fail.
// When a limit trips, see the "When a size limit trips" bullet under Rules in
// CLAUDE.md before splitting.
const sizeLimits = {
  name: "budget-builder/size-limits",
  // The copied-in UI kit isn't ours to reshape, and migrations are SQL.
  ignores: ["components/ui/**", "supabase/migrations/**"],
  plugins: { sonarjs },
  rules: {
    // A file may pass the cap only with a disable comment that says why,
    // such as naming the deep module's interface.
    "max-lines": ["error", { max: 500, skipBlankLines: true, skipComments: true }],
    "max-lines-per-function": ["error", { max: 80, skipBlankLines: true, skipComments: true }],
    "max-depth": ["error", 3],
    "max-params": ["error", 4],
    "sonarjs/cognitive-complexity": ["error", 15],
  },
};

// A long list of test cases is fine, so the function limits are off for tests
// and their fixtures. The file cap still applies.
const testFunctionLimitsOff = {
  name: "budget-builder/test-function-limits-off",
  files: ["**/*.test.{ts,tsx}", "**/*.spec.ts", "**/__fixtures__/**", "supabase/tests/**"],
  rules: {
    "max-lines-per-function": "off",
    "max-depth": "off",
    "max-params": "off",
    "sonarjs/cognitive-complexity": "off",
  },
};

// Every disable comment names its rules and says why after "--", so every
// exemption explains itself.
const disableNeedsReason = {
  name: "budget-builder/disable-needs-reason",
  plugins: comments.recommended.plugins,
  rules: {
    "@eslint-community/eslint-comments/require-description": "error",
    "@eslint-community/eslint-comments/no-unlimited-disable": "error",
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  sizeLimits,
  testFunctionLimitsOff,
  disableNeedsReason,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "demo/.next/**",
    "demo/out/**",
    "out/**",
    "build/**",
    // Agent worktrees are whole checkouts, each with its own lint run.
    ".claude/worktrees/**",
    // Workflow scripts run inside Claude Code, with a top-level return.
    ".claude/workflows/**",
  ]),
]);

export default eslintConfig;
