import { describe, expect, it } from "vitest";
import {
  ACCOUNT_KINDS,
  isAccountKind,
  kindDetails,
  kindOf,
  kindOptions,
  kindsFor,
} from "./accountKinds";

describe("kindDetails", () => {
  it.each([
    ["chase-checking", "Chase Checking", "chase-bank", "USD", "US", false],
    ["chase-savings", "Chase Savings", "chase-bank", "USD", "US", true],
    ["chase-card", "Chase Credit Card", "chase-card", "USD", "US", false],
    ["commerzbank-girokonto", "Commerzbank Girokonto", "commerzbank", "EUR", "DE", false],
    ["commerzbank-savings", "Commerzbank Savings", "commerzbank", "EUR", "DE", true],
  ] as const)(
    "gives %s its statement format, currency and country",
    (kind, label, format, currency, country, isSavings) => {
      expect(kindDetails(kind)).toEqual({
        label,
        format,
        currency,
        country,
        isSavings,
      });
    },
  );
});

describe("kindsFor", () => {
  it("offers only the Chase kinds in US-only mode", () => {
    expect(kindsFor("us-only")).toEqual([
      "chase-checking",
      "chase-savings",
      "chase-card",
    ]);
  });

  it("offers every kind for the US and Germany", () => {
    expect(kindsFor("us-and-germany")).toEqual([...ACCOUNT_KINDS]);
  });

  it("treats an owner who hasn't chosen as US and Germany", () => {
    expect(kindsFor(null)).toEqual([...ACCOUNT_KINDS]);
  });
});

describe("kindOptions", () => {
  it("names each kind and says where its last four digits are", () => {
    expect(kindOptions("us-only")).toEqual([
      {
        value: "chase-checking",
        label: "Chase Checking",
        hint: expect.stringContaining("Chase1234_Activity"),
      },
      {
        value: "chase-savings",
        label: "Chase Savings",
        hint: expect.stringContaining("Chase1234_Activity"),
      },
      {
        value: "chase-card",
        label: "Chase Credit Card",
        hint: expect.stringContaining("Chase1234_Activity"),
      },
    ]);
    expect(kindOptions("us-and-germany")[3].hint).toContain("IBAN");
  });
});

describe("isAccountKind", () => {
  it.each(["chase-card", "commerzbank-savings"])("knows %s", (kind) => {
    expect(isAccountKind(kind)).toBe(true);
  });

  it.each(["chase-bank", "", null, 4])("refuses %s", (value) => {
    expect(isAccountKind(value)).toBe(false);
  });
});

describe("kindOf", () => {
  it.each([
    ["chase-bank", false, "chase-checking"],
    ["chase-bank", true, "chase-savings"],
    ["chase-card", false, "chase-card"],
    ["chase-card", true, "chase-card"],
    ["commerzbank", false, "commerzbank-girokonto"],
    ["commerzbank", true, "commerzbank-savings"],
  ] as const)("reads %s with savings %s as %s", (format, isSavings, kind) => {
    expect(kindOf({ format, is_savings: isSavings })).toBe(kind);
  });
});
