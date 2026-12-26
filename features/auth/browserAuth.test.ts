import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { signIn, signOut } from "./browserAuth";

const fakes = vi.hoisted(() => ({
  auth: { signInWithPassword: vi.fn(), signOut: vi.fn() },
  reported: [] as unknown[],
}));

vi.mock("@supabase/ssr", () => ({ createBrowserClient: () => ({ auth: fakes.auth }) }));
vi.mock("./supabaseEnv", () => ({ supabaseEnv: () => ({ url: "http://login.example.com", key: "made-up" }) }));
vi.mock("@/features/monitoring/reportInBrowser", async () => {
  const { reporterTo } = await import("@/features/monitoring/reporter");
  return { reportInBrowser: reporterTo((failure) => fakes.reported.push(failure)) };
});

const EMAIL = "sample.owner@example.com";
/** What the service said, which quotes what was typed. */
const SAID = `SAMPLE text about ${EMAIL}`;

const logIn = () => signIn(EMAIL, "SAMPLE password");

beforeEach(() => {
  fakes.reported.length = 0;
  fakes.auth.signInWithPassword.mockResolvedValue({ error: null });
  fakes.auth.signOut.mockResolvedValue({ error: null });
});

describe("signIn", () => {
  it("reports nothing when it works", async () => {
    expect(await logIn()).toEqual({ ok: true });
    expectReports(fakes.reported, []);
  });

  it.each([
    [
      "a wrong password",
      new AuthApiError(SAID, 400, "invalid_credentials"),
      "The email or password is incorrect. Check them and try again.",
    ],
    [
      "too many tries",
      new AuthApiError(SAID, 429, "over_request_rate_limit"),
      "Too many attempts. Wait a few minutes, then try again.",
    ],
    [
      "an address in the wrong form",
      new AuthApiError(SAID, 422, "validation_failed"),
      "The request didn't complete. Try again.",
    ],
  ])("doesn't report %s", async (_name, error, message) => {
    fakes.auth.signInWithPassword.mockResolvedValue({ error });

    expect(await logIn()).toEqual({ ok: false, message });
    expectReports(fakes.reported, []);
  });

  it.each([
    [
      "a service that can't be reached",
      new AuthRetryableFetchError(SAID, 0),
      "The login service can't be reached. Check your connection and try again.",
    ],
    [
      "a service that breaks",
      new AuthApiError(SAID, 500, "unexpected_failure"),
      "The request didn't complete. Try again.",
    ],
    [
      "a refusal with no reason, as for a wrong project key",
      new AuthApiError(SAID, 401, undefined),
      "The request didn't complete. Try again.",
    ],
    ["an error nobody expected", new TypeError(SAID), "The request didn't complete. Try again."],
  ])("reports %s, by its code alone", async (_name, error, message) => {
    fakes.auth.signInWithPassword.mockResolvedValue({ error });

    expect(await logIn()).toEqual({ ok: false, message });
    expectReports(fakes.reported, ["log-in"]);
    expect(JSON.stringify(fakes.reported)).not.toContain(EMAIL);
  });
});

describe("signOut", () => {
  it("reports nothing when it works", async () => {
    expect(await signOut()).toEqual({ ok: true });
    expectReports(fakes.reported, []);
  });

  it("doesn't report a session that has already ended", async () => {
    fakes.auth.signOut.mockResolvedValue({ error: new AuthSessionMissingError() });

    expect(await signOut()).toEqual({ ok: false, message: "The request didn't complete. Try again." });
    expectReports(fakes.reported, []);
  });


  it("reports a failure, by its code alone", async () => {
    fakes.auth.signOut.mockResolvedValue({ error: new AuthRetryableFetchError(SAID, 0) });

    expect(await signOut()).toEqual({
      ok: false,
      message: "The login service can't be reached. Check your connection and try again.",
    });
    expectReports(fakes.reported, ["log-out"]);
  });
});
