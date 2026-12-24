import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthReader } from "./readAuthStage";
import { requireSession } from "./requireSession";

const client = vi.hoisted(() => ({ auth: null as AuthReader | null }));

// React's server build, which pages use. In its ordinary build, `cache` does nothing.
vi.mock("react", async () => {
  const { createRequire } = await import("node:module");
  const { dirname, join } = await import("node:path");
  const load = createRequire(import.meta.url);
  return load(join(dirname(load.resolve("react")), "cjs/react.react-server.development.js"));
});
vi.mock("@supabase/ssr", () => ({ createServerClient: () => client }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [] }) }));
vi.mock("next/navigation", () => ({
  // Next's own redirect throws too, so nothing after it runs.
  redirect: (path: string) => {
    throw new Error(`redirect to ${path}`);
  },
}));

const never = () => new Promise<never>(() => {});

type RenderCache = { getCacheForType: (create: () => unknown) => unknown; getOwner: () => null };

/** Where React keeps the cache of the page it's rendering, or null outside a render. */
const rendering = (
  React as unknown as {
    __SERVER_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { A: RenderCache | null };
  }
).__SERVER_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

/** Starts a page's render, with a cache of its own, as Next does for each request. */
function startRender(): void {
  const caches = new Map<unknown, unknown>();
  rendering.A = {
    getCacheForType(create) {
      if (!caches.has(create)) caches.set(create, create());
      return caches.get(create);
    },
    getOwner: () => null,
  };
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://login.example.com");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "made-up-key");
});

afterEach(() => {
  rendering.A = null;
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function answering(aal: string | null) {
  client.auth = {
    getClaims: async () => ({
      data: aal === null ? null : { claims: { aal } },
      error: null,
    }),
    getUser: never,
  };
}

describe("requireSession", () => {
  it("lets a full session through", async () => {
    answering("aal2");

    await expect(requireSession()).resolves.toBeUndefined();
  });

  it("sends a logged-out visitor to Log In", async () => {
    answering(null);

    await expect(requireSession()).rejects.toThrow("redirect to /login");
  });

  it("goes to Log In after 3 seconds when the login service never answers", async () => {
    vi.useFakeTimers();
    client.auth = { getClaims: never, getUser: never };
    const result = expect(requireSession()).rejects.toThrow("redirect to /login");

    await vi.advanceTimersByTimeAsync(3_000);
    await result;
  });

  // On hosted, each check is a call to the login service.
  it("checks once for a page and its layout", async () => {
    answering("aal2");
    const getClaims = vi.spyOn(client.auth as AuthReader, "getClaims");

    startRender();
    await requireSession();
    await requireSession();

    expect(getClaims).toHaveBeenCalledTimes(1);
  });

  it("refuses both a page and its layout when their one check says logged out", async () => {
    answering(null);

    startRender();

    await expect(requireSession()).rejects.toThrow("redirect to /login");
    await expect(requireSession()).rejects.toThrow("redirect to /login");
  });

  it("checks again for the next page, so an ended session is noticed", async () => {
    answering("aal2");
    startRender();
    await requireSession();

    answering(null);
    startRender();

    await expect(requireSession()).rejects.toThrow("redirect to /login");
  });

  // An action runs outside a render, so nothing is kept from one to the next.
  it("checks again for every action", async () => {
    answering("aal2");
    await requireSession();

    answering(null);

    await expect(requireSession()).rejects.toThrow("redirect to /login");
  });
});
