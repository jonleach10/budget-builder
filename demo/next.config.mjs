import { fileURLToPath } from "node:url";
import { BASE_PATH } from "../features/demo/settings.ts";

const repo = fileURLToPath(new URL("..", import.meta.url));

/**
 * The demo is files only. Nothing runs on a server, so there's no login service, no
 * database and no secret behind it. Build it from the repo's folder: next build demo.
 * The portfolio's site serves the files, from the folder that BASE_PATH names.
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  output: "export",
  basePath: BASE_PATH,
  turbopack: { root: repo },
  outputFileTracingRoot: repo,
  experimental: { agentUpgrade: "security" },
};

export default nextConfig;
