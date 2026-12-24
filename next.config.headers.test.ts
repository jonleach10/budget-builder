import type { NextConfig } from "next";
import {
  unstable_doesMiddlewareMatch as doesProxyMatch,
  unstable_getResponseFromNextConfig as responseFromConfig,
} from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { ROUTES } from "./features/monitoring/routes";
import { config as proxyConfig } from "./proxy";

/**
 * The headers the config sets, read through the config itself. It loads
 * @sentry/nextjs, which is why this file gets modules of its own (vitest.config.ts).
 */

type HeaderRule = { source: string; headers: { key: string; value: string }[] };

const POLICY = "content-security-policy";

async function nextConfig(): Promise<NextConfig> {
  // @ts-expect-error -- The config is plain JavaScript, with no types.
  return (await import("./next.config.mjs")).default;
}

async function rules(): Promise<HeaderRule[]> {
  return (await (await nextConfig()).headers?.()) ?? [];
}

async function proxySees(address: string): Promise<boolean> {
  return doesProxyMatch({ config: proxyConfig, nextConfig: await nextConfig(), url: address });
}

async function policyFromConfig(address: string): Promise<string | null> {
  const response = await responseFromConfig({
    url: `https://budget.example.com${address}`,
    nextConfig: await nextConfig(),
  });
  return response.headers.get(POLICY);
}

describe("the config's headers", () => {
  it("are on every address", async () => {
    const [everywhere] = await rules();

    expect(everywhere).toEqual({
      source: "/:path*",
      headers: [
        { key: "strict-transport-security", value: "max-age=63072000" },
        { key: "x-content-type-options", value: "nosniff" },
        { key: "referrer-policy", value: "same-origin" },
      ],
    });
  });

  // Matched as Next does it. An address in neither list would have no policy.
  it.each([
    "/_next/static/chunks/a.js",
    "/_next/static",
    "/_next/staticfoo",
    "/_next/image",
    "/_next/image?url=%2Fa.png&w=64&q=75",
    "/_next/image/foo",
    "/_next/imagefoo",
    "/favicon.ico",
    "/favicon.ico/budget",
    "/favicon.icofoo",
    "/a.png",
    "/budget/a.svg",
    "/deep/down/a.webp",
  ])("give %s the policy for files, since the proxy never sees it", async (address) => {
    expect(await proxySees(address)).toBe(false);
    expect(await policyFromConfig(address)).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    );
  });

  it.each([...ROUTES, "/no-such-page", "/_next", "/_next/data", "/a.png/b", "/a.pdf", "/favicon"])(
    "leave the policy for %s to the proxy",
    async (address) => {
      expect(await proxySees(address)).toBe(true);
      expect(await policyFromConfig(address)).toBeNull();
    },
  );

  it("are lowercase, so the proxy's policy replaces one here instead of joining it", async () => {
    for (const { headers } of await rules()) {
      for (const { key } of headers) expect(key).toBe(key.toLowerCase());
    }
  });

  it("have no colon in a value, which Next would read as part of an address", async () => {
    for (const { headers } of await rules()) {
      for (const { value } of headers) expect(value).not.toContain(":");
    }
  });
});
