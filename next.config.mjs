import { withSentryConfig } from "@sentry/nextjs/config";

/**
 * What proxy.ts leaves to Next: files, never screens. Its matcher skips whatever
 * starts with the first two, so these do as well. Keep the two in step.
 */
const FILES = [
  "/_next/:file((?:static|image).*)",
  "/:file(favicon\\.ico.*)",
  "/:file(.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico))",
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // proxy.ts sets the policy for every page, because it holds a value per request.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "strict-transport-security", value: "max-age=63072000" },
        { key: "x-content-type-options", value: "nosniff" },
        { key: "referrer-policy", value: "same-origin" },
      ],
    },
    ...FILES.map((source) => ({
      source,
      headers: [
        {
          key: "content-security-policy",
          value: "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
        },
      ],
    })),
  ],
  // Development only. The sandbox's browser opens this machine by its number,
  // and Next would refuse its scripts to any address but `localhost`.
  allowedDevOrigins: ["127.0.0.1"],
  logging: {
    // Next prints server action arguments in dev, and those can hold row data.
    serverFunctions: false,
  },
  experimental: {
    agentUpgrade: "security",
    staleTimes: {
      // Keeps a visited screen in the browser for 60 seconds, so Back, a
      // revisit or a tab switch shows it at once instead of reading it all
      // again. Every server action calls revalidatePath, and in Next 16 any
      // revalidatePath in an action clears this whole cache, so a write here
      // never leaves a stale screen. Only a change made in another tab or on
      // another device can show up to 60 seconds late. Accounts is kept too:
      // only its bare address follows the last-account cookie, and links in the
      // app name the account instead (accountsHref).
      dynamic: 60,
      // How long a page fetched ahead (a hover on a sidebar link or a month
      // arrow) is kept, and how long a visited page can fill such a fetch.
      // Next's default is 5 minutes; 60 seconds means a page fetched ahead is
      // never older than a visited one.
      static: 60,
    },
  },
};

// Source maps go up through Sentry's command-line tool, which reports its own
// use to Sentry unless this is set. `telemetry` below only covers the plugin.
process.env.SENTRY_CLI_NO_TELEMETRY = "1";

/**
 * What the build tells Sentry: the source maps and the commit's code, and only
 * when SENTRY_AUTH_TOKEN is set. See docs/adr/0015.
 * @type {import('@sentry/nextjs/config').SentryBuildOptions}
 */
const sentryBuild = {
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  telemetry: false,
  silent: true,
  // Removes every source map the browser could fetch, uploaded or not.
  sourcemaps: { delete: true },
  release: {
    // Without a name the plugin finds the commit itself, and ignores the rest
    // of these. The scrubber leaves out a release that isn't a commit.
    name: process.env.VERCEL_GIT_COMMIT_SHA || "unknown",
    create: false,
    finalize: false,
    // On Vercel, these two would send the commits and the deploy's address.
    setCommits: false,
    deploy: false,
  },
  buildTimeInstrumentation: false,
  routeManifestInjection: false,
  // Left out, a Vercel build adds a route that anyone can send reports through.
  tunnelRoute: false,
  bundleSizeOptimizations: { excludeTracing: true, excludeDebugStatements: true },
  suppressOnRouterTransitionStartWarning: true,
  // The error isn't printed, and Sentry being down can't stop a deploy.
  errorHandler: () => console.warn("Source maps weren't uploaded to Sentry. The build continues."),
};

export default withSentryConfig(nextConfig, sentryBuild);
