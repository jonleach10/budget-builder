import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("..", import.meta.url));

/**
 * The demo is files only. Nothing runs on a server, so there's no login service, no
 * database and no secret behind it. Build it from the repo's folder: next build demo.
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  output: "export",
  turbopack: { root: repo },
  outputFileTracingRoot: repo,
  experimental: { agentUpgrade: "security" },
};

export default nextConfig;
