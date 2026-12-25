import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { authErrorMessage, ownerCanFix } from "./authErrorMessage";

function apiError(code: string): AuthApiError {
  return new AuthApiError("raw server text", 400, code);
}

describe("authErrorMessage", () => {
  it("gives one message for a wrong email or a wrong password", () => {
    expect(authErrorMessage(apiError("invalid_credentials"))).toBe(
      "The email or password is incorrect. Check them and try again.",
    );
  });

  it("explains a wrong code", () => {
    expect(authErrorMessage(apiError("mfa_verification_failed"))).toBe(
      "That code is incorrect. Enter the current code from your authenticator app.",
    );
  });

  it("explains an expired code", () => {
    expect(authErrorMessage(apiError("mfa_challenge_expired"))).toBe(
      "That code expired. Enter the current code from your authenticator app.",
    );
  });

  it("explains too many attempts", () => {
    expect(authErrorMessage(apiError("over_request_rate_limit"))).toBe(
      "Too many attempts. Wait a few minutes, then try again.",
    );
  });

  it("explains a connection failure", () => {
    expect(
      authErrorMessage(new AuthRetryableFetchError("raw server text", 503)),
    ).toBe(
      "The login service can't be reached. Check your connection and try again.",
    );
  });

  it("falls back for a code it doesn't know", () => {
    expect(authErrorMessage(apiError("user_banned"))).toBe(
      "The request didn't complete. Try again.",
    );
  });

  it.each([
    ["an error with no code", new Error("raw server text")],
    ["a string", "raw server text"],
    ["nothing", undefined],
  ])("falls back for %s", (_name, error) => {
    expect(authErrorMessage(error)).toBe(
      "The request didn't complete. Try again.",
    );
  });

  it("never shows the server's own text", () => {
    expect(authErrorMessage(apiError("user_banned"))).not.toContain("raw");
  });

  it("doesn't read a message off the object's prototype", () => {
    expect(authErrorMessage(apiError("constructor"))).toBe(
      "The request didn't complete. Try again.",
    );
  });
});

describe("ownerCanFix", () => {
  it.each([
    ["a wrong password", apiError("invalid_credentials"), true],
    ["too many tries", new AuthApiError("raw server text", 429, "over_request_rate_limit"), true],
    ["a refusal with a code nobody listed", new AuthApiError("raw server text", 422, "user_banned"), true],
    ["a session that has ended", new AuthSessionMissingError(), true],
    ["a refresh the service refuses", new AuthApiError("raw server text", 400, "refresh_token_not_found"), true],
    ["a refusal with no code, as for a wrong project key", new AuthApiError("raw server text", 401, undefined), false],
    ["a service that breaks", new AuthApiError("raw server text", 500, "unexpected_failure"), false],
    ["a service that can't be reached", new AuthRetryableFetchError("raw server text", 503), false],
    ["an error from anywhere else", new Error("raw server text"), false],
    ["nothing", undefined, false],
  ])("is %s", (_name, error, fixable) => {
    expect(ownerCanFix(error)).toBe(fixable);
  });
});
