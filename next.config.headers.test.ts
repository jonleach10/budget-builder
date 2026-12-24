import { describe, expect, it } from "vitest";
import { config as proxyConfig } from "./proxy";

/**
 * The headers the config sets, read through the config itself. It loads
 * @sentry/nextjs, which is why this file gets modules of its own (vitest.config.ts).
 */

type HeaderRule = { source: string; headers: { key: string; value: string }[] };

async function rules(): Promise<HeaderRule[]> {
  // @ts-expect-error -- The config is plain JavaScript, with no types.
  const { default: config } = await import("./next.config.mjs");
  return config.headers();
}

const POLICY = "content-security-policy";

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

  it("give files a policy of their own, since the proxy never sees them", async () => {
    const files = (await rules()).slice(1);

    expect(files.map(({ source }) => source)).toEqual([
      "/_next/static/:path*",
      "/_next/image",
      "/favicon.ico",
      "/:file(.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico))",
    ]);
    for (const { source, headers } of files) {
      expect(headers, source).toEqual([
        { key: POLICY, value: "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" },
      ]);
    }
  });

  it("cover just what the proxy leaves out, and no screen", async () => {
    const files = (await rules()).slice(1).map(({ source }) => source);
    const [matcher] = proxyConfig.matcher;

    // The list in the proxy's matcher, which a file type added there would change.
    expect(matcher).toBe(
      "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
    );
    expect(files).not.toContain("/:path*");
  });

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
