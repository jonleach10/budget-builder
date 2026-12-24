import { describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter } from "@/features/monitoring/__fixtures__/fakeReporter";
import { REFUSED } from "./__fixtures__/replyingClient";
import { changedRows } from "./actionResult";

describe("changedRows", () => {
  it("is done when the write returned a row", () => {
    const { report, reported } = fakeReporter();

    expect(changedRows({ data: [{ id: "a" }], error: null }, "change-row", report)).toBe("done");
    expectReports(reported, []);
  });

  it("is missing when no row matched, which Supabase doesn't call an error", () => {
    const { report, reported } = fakeReporter();

    expect(changedRows({ data: [], error: null }, "change-row", report)).toBe("missing");
    expectReports(reported, []);
  });

  it("is failed when the write returned an error, and reports the write by name alone", () => {
    const { report, reported } = fakeReporter();

    expect(changedRows(REFUSED, "change-row", report)).toBe("failed");
    expectReports(reported, ["change-row"]);
  });
});
