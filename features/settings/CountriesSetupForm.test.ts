import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CountriesSetupForm } from "./CountriesSetupForm";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

describe("CountriesSetupForm", () => {
  const html = renderToStaticMarkup(createElement(CountriesSetupForm));

  it("offers US Only and US and Germany as radio buttons, with what each gives", () => {
    expect(html.match(/<input[^>]*type="radio"[^>]*>/g)).toHaveLength(2);
    expect(html.indexOf("US Only")).toBeLessThan(html.indexOf("US and Germany"));
    expect(html).toContain("Chase accounts and one budget in USD.");
    expect(html).toContain("Chase and Commerzbank accounts");
  });

  it("chooses nothing for the owner, so Continue is unavailable at first", () => {
    expect(html).not.toContain("checked");
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Continue<\/button>/);
  });

  it("shows keyboard focus on the tile around each radio button", () => {
    expect(html).toContain("has-[:focus-visible]:ring-2");
  });
});
