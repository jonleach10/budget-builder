import { afterEach, describe, expect, it, vi } from "vitest";
import { BackupError } from "@/features/data/backupError";
import { reportInBrowser } from "./reportInBrowser";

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
