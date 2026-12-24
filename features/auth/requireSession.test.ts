import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthReader } from "./readAuthStage";
import { requireSession } from "./requireSession";

const client = vi.hoisted(() => ({ auth: null as AuthReader | null }));

vi.mock("@supabase/ssr", () => ({ createServerClient: () => client }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [] }) }));
vi.mock("next/navigation", () => ({
  // Next's own redirect throws too, so nothing after it runs.
  redirect: (path: string) => {
    throw new Error(`redirect to ${path}`);
  },
}));

const never = () => new Promise<never>(() => {});

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://login.example.com");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "made-up-key");
});

afterEach(() => {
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
});
