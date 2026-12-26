import { describe, expect, it } from "vitest";
import {
  asksToLogIn,
  isLoggedOut,
  LOGGED_OUT,
  LOGGED_OUT_BACKUP,
  LOGGED_OUT_REPLY,
} from "./loggedOut";
import { NO_ANSWER } from "./outOfStep";

describe("isLoggedOut", () => {
  it("knows the proxy's refusal, as Next throws it", () => {
    expect(isLoggedOut(new Error(LOGGED_OUT_REPLY))).toBe(true);
  });

  it.each([
    ["a lost connection", new TypeError("Failed to fetch")],
    ["an outage of the login service", new Error("An unexpected response was received from the server.")],
    ["something that isn't an error", LOGGED_OUT_REPLY],
  ])("leaves out %s", (_name, error) => {
    expect(isLoggedOut(error)).toBe(false);
  });
});

describe("asksToLogIn", () => {
  it("puts Log In beside the two logged-out messages and no other", () => {
    expect(asksToLogIn(LOGGED_OUT.message)).toBe(true);
    expect(asksToLogIn(LOGGED_OUT_BACKUP.message)).toBe(true);
    expect(asksToLogIn(NO_ANSWER.message)).toBe(false);
  });
});
