import { globSync } from "node:fs";
import { resolve } from "node:path";
import type { Metadata } from "next";
import { describe, expect, it, vi } from "vitest";
import { items } from "@/components/app-sidebar";
import { metadata as appMetadata } from "./layout";

// Next's compiler replaces these calls, so outside it they load no font.
vi.mock("next/font/google", () => {
  const font = () => ({ variable: "" });
  return { Inter: font, Space_Grotesk: font, JetBrains_Mono: font };
});

/** What the browser's tab reads on each screen. */
const TITLES: Record<string, string> = {
  "/": "Budget Builder",
  "/[...path]": "Page Not Found · Budget Builder",
  "/accounts": "Accounts · Budget Builder",
  "/budget": "Budget · Budget Builder",
  "/import": "Import · Budget Builder",
  "/login": "Log In · Budget Builder",
  "/login/mfa": "Enter Code · Budget Builder",
  "/login/mfa/setup": "Set Up Authenticator · Budget Builder",
  "/login/unavailable": "Login Unavailable · Budget Builder",
  "/overview": "Overview · Budget Builder",
  "/review": "Review Inbox · Budget Builder",
  "/rules": "Rules · Budget Builder",
  "/settings": "Settings · Budget Builder",
  "/setup": "Choose Your Countries · Budget Builder",
  "/setup/accounts": "Add Your Accounts · Budget Builder",
  "/test-error": "Test Error · Budget Builder",
  "/transactions": "Transactions · Budget Builder",
};

type PageModule = { metadata?: Metadata; generateMetadata?: unknown };

/** Each screen's address and file. A folder in parentheses isn't in the address. */
const PAGES = globSync("app/**/page.tsx")
  .map((file) => ({
    file,
    route: file.replace(/^app|\/\([^)]+\)|\/page\.tsx$/g, "") || "/",
  }))
  .sort((a, b) => a.route.localeCompare(b.route));

const pageModule = (file: string): Promise<PageModule> => import(resolve(file));

/** The root layout's template around a screen's own name, or its default, as Next fills it in. */
function tabTitle(name: unknown): string {
  const { title } = appMetadata;
  if (typeof title !== "object" || title === null || !("template" in title)) {
    return "no template in app/layout.tsx";
  }
  if (name === undefined) return "default" in title ? title.default : "no default in app/layout.tsx";
  return String(title.template).replace("%s", String(name));
}

describe("tab titles", () => {
  it("covers every screen in the app", () => {
    expect(PAGES.map(({ route }) => route).sort()).toEqual(Object.keys(TITLES).sort());
  });

  it.each(PAGES)("names $route", async ({ route, file }) => {
    const { metadata } = await pageModule(file);

    expect(tabTitle(metadata?.title)).toBe(TITLES[route]);
  });

  // A title built from a request could hold an account's name or an amount.
  it.each(PAGES)("never builds $route's title from data", async ({ file }) => {
    expect(await pageModule(file)).not.toHaveProperty("generateMetadata");
  });

  it.each(items)("calls $url what the sidebar calls it", ({ title, url }) => {
    expect(TITLES[url]).toBe(`${title} · Budget Builder`);
  });

  it("keeps the app's name alone where a page has no title", () => {
    expect(appMetadata.title).toMatchObject({ default: "Budget Builder" });
  });
});

describe("search engines", () => {
  it("are kept out of every page that doesn't say otherwise", () => {
    expect(appMetadata.robots).toEqual({ index: false, follow: false });
  });

  it.each(PAGES)("are told about $route by the intro alone", async ({ route, file }) => {
    const { metadata } = await pageModule(file);

    expect(metadata?.robots).toEqual(route === "/" ? { index: true, follow: true } : undefined);
  });
});
