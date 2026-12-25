import { afterEach, describe, expect, it, vi } from "vitest";
import { BackupError } from "@/features/data/backupError";
import { StatementError } from "@/features/import/errors";
import { reportCrash, reportInBrowser } from "./reportInBrowser";

const reportError = vi.fn();

function withKey(key: string | undefined): void {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", key);
  vi.stubGlobal("reportError", reportError);
}

afterEach(() => {
  reportError.mockReset();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("reportInBrowser", () => {
  it("hands the failure to the browser as it is, as if nothing had caught it", () => {
    withKey("https://key@example.com/1");
    const failure = new BackupError("table-incomplete");

    reportInBrowser(failure);

    expect(reportError.mock.calls).toEqual([[failure]]);
  });

  it("keeps back a failure the owner can put right", () => {
    withKey("https://key@example.com/1");

    reportInBrowser(new BackupError("changed-meanwhile"));

    expect(reportError).not.toHaveBeenCalled();
  });

  it.each([[undefined], [""]])("does nothing with a key of %j", (key) => {
    withKey(key);

    reportInBrowser(new BackupError("table-incomplete"));

    expect(reportError).not.toHaveBeenCalled();
  });

  it("never throws, so a browser without reportError shows the same message", () => {
    withKey("https://key@example.com/1");
    vi.stubGlobal("reportError", undefined);

    expect(() => reportInBrowser(new BackupError("table-incomplete"))).not.toThrow();
  });
});

describe("reportCrash", () => {
  const crash = new TypeError("SAMPLE REWE");

  it.each([
    ["an error", crash],
    ["an error the owner could put right, because here it crashed a page", new StatementError("no-rows")],
    ["thrown text", "SAMPLE REWE"],
    ["a thrown null", null],
  ])("hands %s to the browser once, as it is", (_name, thrown) => {
    withKey("https://key@example.com/1");

    reportCrash(thrown);

    expect(reportError).toHaveBeenCalledOnce();
    expect(reportError.mock.calls[0][0]).toBe(thrown);
  });

  // Next puts a digest on a server's error, and the server has already reported it.
  it("leaves out a crash on the server, so it isn't reported twice", () => {
    withKey("https://key@example.com/1");

    reportCrash(Object.assign(new Error("An error occurred"), { digest: "1234567890" }));

    expect(reportError).not.toHaveBeenCalled();
  });

  it.each([[undefined], [""]])("does nothing with a key of %j", (key) => {
    withKey(key);

    reportCrash(crash);

    expect(reportError).not.toHaveBeenCalled();
  });

  it("never throws, so a browser without reportError still shows the error page", () => {
    withKey("https://key@example.com/1");
    vi.stubGlobal("reportError", undefined);

    expect(() => reportCrash(crash)).not.toThrow();
  });
});
