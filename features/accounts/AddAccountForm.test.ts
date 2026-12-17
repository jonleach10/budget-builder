import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { kindOptions } from "./accountKinds";
import { AddAccountForm } from "./AddAccountForm";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));

function render(countries: "us-only" | "us-and-germany"): string {
  return renderToStaticMarkup(
    createElement(AddAccountForm, { kinds: kindOptions(countries) }),
  );
}

describe("AddAccountForm", () => {
  it("asks for the type, a name and the last four digits, and nothing else", () => {
    const html = render("us-and-germany");

    expect(html.match(/<label/g)).toHaveLength(3);
    expect(html).toContain(">Account Type</label>");
    expect(html).toContain(">Name</label>");
    expect(html).toContain(">Last Four Digits</label>");
    expect(html).not.toMatch(/currency|country/i);
  });

  it("lists every type for the US and Germany, Chase first", () => {
    const html = render("us-and-germany");

    expect([...html.matchAll(/<option[^>]*>([^<]+)</g)].map(([, label]) => label)).toEqual([
      "Chase Checking",
      "Chase Savings",
      "Chase Credit Card",
      "Commerzbank Girokonto",
      "Commerzbank Savings",
    ]);
  });

  it("lists only the Chase types in US-only mode", () => {
    expect(render("us-only")).not.toContain("Commerzbank");
  });

  it("says where the first type's last four digits are", () => {
    expect(render("us-only")).toContain(
      "The four digits after Chase in the statement&#x27;s file name, such as Chase1234_Activity.",
    );
  });

  it("asks for digits on a phone keyboard, four at most", () => {
    expect(render("us-only")).toMatch(
      /<input[^>]*placeholder="1234"[^>]*inputMode="numeric"[^>]*maxLength="4"/,
    );
  });
});
