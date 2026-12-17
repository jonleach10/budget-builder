import { describe, expect, it } from "vitest";
import {
  baseCurrencyText,
  COUNTRY_CHOICES,
  countriesSwitch,
  settingsSubtitle,
} from "./countriesText";

const GERMANY = /Germany|German|Commerzbank|Combined|EUR/;

describe("COUNTRY_CHOICES", () => {
  it("offers US Only, then US and Germany", () => {
    expect(COUNTRY_CHOICES.map(({ value, label }) => [value, label])).toEqual([
      ["us-only", "US Only"],
      ["us-and-germany", "US and Germany"],
    ]);
  });

  it("says what each choice gives", () => {
    expect(COUNTRY_CHOICES[0].hint).not.toMatch(GERMANY);
    expect(COUNTRY_CHOICES[1].hint).toContain("Commerzbank");
  });
});

describe("Settings text", () => {
  it("keeps today's text with US and Germany", () => {
    expect(settingsSubtitle("us-and-germany")).toBe(
      "Categories are shared by the US and Germany budgets.",
    );
    expect(baseCurrencyText("us-and-germany")).toBe(
      "Combined views and stored conversions use this currency.",
    );
  });

  it("names no German budget, bank or Combined view with US Only", () => {
    expect(settingsSubtitle("us-only")).not.toMatch(GERMANY);
    expect(baseCurrencyText("us-only")).not.toMatch(GERMANY);
  });
});

describe("countriesSwitch", () => {
  it("offers US and Germany from US Only, and says nothing was deleted", () => {
    const offer = countriesSwitch("us-only");

    expect(offer.current).toEqual(COUNTRY_CHOICES[0]);
    expect(offer.target).toBe("us-and-germany");
    expect(offer.button).toBe("Switch to US and Germany...");
    expect(offer.title).toBe("Switch to US and Germany");
    expect(offer.text).toContain("Nothing was deleted");
    expect(offer.confirm).toBe("Switch to US and Germany");
    expect(offer.done).toBe("Switched to US and Germany.");
  });

  it("offers US Only from US and Germany, and says what it hides and that nothing is deleted", () => {
    const offer = countriesSwitch("us-and-germany");

    expect(offer.current).toEqual(COUNTRY_CHOICES[1]);
    expect(offer.target).toBe("us-only");
    expect(offer.button).toBe("Switch to US Only...");
    expect(offer.text).toMatch(/hides the Germany budget/);
    expect(offer.text).toContain("Nothing is deleted");
    expect(offer.done).toBe("Switched to US Only.");
  });
});
