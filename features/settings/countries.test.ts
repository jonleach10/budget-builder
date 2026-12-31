import { describe, expect, it } from "vitest";
import { expectReports } from "@/features/monitoring/__fixtures__/expectReports";
import { fakeReporter } from "@/features/monitoring/__fixtures__/fakeReporter";
import { REFUSED, replyingClient } from "@/lib/__fixtures__/replyingClient";
import { isCountries, saveCountries, SETUP_PATH, setupRedirect } from "./countries";

describe("saveCountries", () => {
  it("reports a failed save by name alone", async () => {
    const { report, reported } = fakeReporter();

    expect(await saveCountries(replyingClient(REFUSED), "us-only", report)).toBe("failed");
    expectReports(reported, ["save-countries"]);
  });

  it("reports nothing when it's saved", async () => {
    const { report, reported } = fakeReporter();

    expect(await saveCountries(replyingClient({}), "us-only", report)).toBe("done");
    expectReports(reported, []);
  });
});

describe("setupRedirect", () => {
  it("sends an owner who hasn't chosen to the setup page", () => {
    expect(setupRedirect(null, false)).toBe(SETUP_PATH);
  });

  it("keeps an owner who hasn't chosen on the setup page", () => {
    expect(setupRedirect(null, true)).toBeNull();
  });

  it.each(["us-only", "us-and-germany"] as const)(
    "lets an owner who chose %s stay where they are",
    (countries) => {
      expect(setupRedirect(countries, false)).toBeNull();
    },
  );

  it.each(["us-only", "us-and-germany"] as const)(
    "sends an owner who chose %s home from the setup page",
    (countries) => {
      expect(setupRedirect(countries, true)).toBe("/overview");
    },
  );
});

describe("isCountries", () => {
  it.each(["us-only", "us-and-germany"])("accepts %s", (value) => {
    expect(isCountries(value)).toBe(true);
  });

  it.each([null, "", "germany-only", "US", 1])("refuses %s", (value) => {
    expect(isCountries(value)).toBe(false);
  });
});
