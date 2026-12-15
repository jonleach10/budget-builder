import { describe, expect, it } from "vitest";
import { isCountries, SETUP_PATH, setupRedirect } from "./countries";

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
      expect(setupRedirect(countries, true)).toBe("/");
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
