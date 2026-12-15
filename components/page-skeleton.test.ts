import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccountSkeleton as AccountsLoading } from "@/features/accounts/AccountSkeleton";
import {
  BudgetSkeleton as BudgetLoading,
  OverviewSkeleton as OverviewLoading,
} from "@/features/budget/ScreenSkeletons";
import { ImportSkeleton as ImportLoading } from "@/features/import/ImportSkeleton";
import { ReviewSkeleton as ReviewLoading } from "@/features/review/ReviewSkeleton";
import { RulesSkeleton as RulesLoading } from "@/features/rules/RulesSkeleton";
import { SettingsSkeleton as SettingsLoading } from "@/features/settings/SettingsSkeleton";
import { TransactionsSkeleton as TransactionsLoading } from "@/features/transactions/TransactionsSkeleton";
import { PageFrame } from "./page-frame";
import { PageSkeleton } from "./page-skeleton";

const render = (component: ComponentType) =>
  renderToStaticMarkup(createElement(component));

const LOADERS: [string, ComponentType][] = [
  ["Overview", OverviewLoading],
  ["Budget", BudgetLoading],
  ["Accounts", AccountsLoading],
  ["Transactions", TransactionsLoading],
  ["Review Inbox", ReviewLoading],
  ["Import", ImportLoading],
  ["Rules", RulesLoading],
  ["Settings", SettingsLoading],
];

/** The class list of the first element in `html` that matches `tag`. */
function classesOf(html: string, tag: RegExp): string {
  const match = html.match(tag);
  if (match === null) throw new Error(`No ${tag} in the markup.`);
  return match[1];
}

describe("route skeletons", () => {
  it.each(LOADERS)("%s shows its real title as the page heading", (title, loader) => {
    const html = render(loader);
    expect(html).toContain(`>${title}</h1>`);
  });

  it.each(LOADERS)("%s tells a screen reader it's loading", (title, loader) => {
    const html = render(loader);
    expect(html).toContain(`<p role="status" class="sr-only">Loading ${title}...</p>`);
    expect(html).toContain('aria-busy="true"');
  });

  it.each(LOADERS)("%s pulses only when motion is allowed", (_title, loader) => {
    const html = render(loader);
    const pulsing = html.match(/class="[^"]*animate-pulse[^"]*"/g) ?? [];

    expect(pulsing.length).toBeGreaterThan(0);
    for (const element of pulsing) {
      expect(element).toContain("motion-reduce:animate-none");
    }
  });

  it.each(LOADERS)("%s hides its shapes from screen readers", (_title, loader) => {
    const html = render(loader);
    const shapes = html.match(/<div[^>]*data-slot="skeleton"[^>]*>/g) ?? [];

    expect(shapes.length).toBeGreaterThan(0);
    for (const shape of shapes) expect(shape).toContain('aria-hidden="true"');
  });

  it.each(LOADERS)("%s holds no text but its title and the loading line", (title, loader) => {
    const text = render(loader)
      .replace(/<[^>]+>/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .join(" ");

    expect([`Loading ${title}... ${title}`, `Loading ${title}... ${title} Loading ${title}... ${title}`]).toContain(text);
  });
});

describe("month screens' skeletons", () => {
  // US Only has no view switch, and Combined has no Save Budget, so a skeleton
  // that can't read the countries or the view shows only the month control.
  it.each([
    ["Overview", OverviewLoading],
    ["Budget", BudgetLoading],
  ])("%s shows the month control and nothing else in its header", (_title, loader) => {
    const header = classesOf(render(loader), /<header[^>]*>(.*?)<\/header>/);
    const shapes = header.match(/data-slot="skeleton"[^>]*class="[^"]*"/g) ?? [];

    expect(header).not.toContain("bg-frost-wash");
    // The subtitle, the month name and the two arrows.
    expect(shapes).toHaveLength(4);
    expect(shapes.filter((shape) => shape.includes("size-11 rounded-full"))).toHaveLength(2);
  });

  it("leaves Save Budget out of Budget's body too", () => {
    expect(render(BudgetLoading)).not.toContain("h-11 rounded-full md:h-9 w-full");
  });
});

describe("PageSkeleton", () => {
  // The skeleton copies PageFrame's classes; these pin the copy, so the title
  // and controls don't move when the screen replaces the skeleton.
  const frame = renderToStaticMarkup(
    PageFrame({ title: "Budget", subtitle: "May 2026", children: "body" }),
  );
  const skeleton = renderToStaticMarkup(
    createElement(PageSkeleton, { title: "Budget" }, "body"),
  );

  it("lays out the page column as PageFrame does", () => {
    expect(classesOf(skeleton, /^<div aria-busy="true" class="([^"]*)"/)).toBe(
      classesOf(frame, /^<div class="([^"]*)"/),
    );
  });

  it("lays out the heading row and title as PageFrame does", () => {
    expect(classesOf(skeleton, /<header class="([^"]*)"/)).toBe(
      classesOf(frame, /<header class="([^"]*)"/),
    );
    expect(classesOf(skeleton, /<h1 class="([^"]*)"/)).toBe(
      classesOf(frame, /<h1 class="([^"]*)"/),
    );
  });

  it("gives the subtitle bar the subtitle's line height", () => {
    expect(classesOf(skeleton, /<header[^>]*><div class="[^"]*"><h1[^>]*>[^<]*<\/h1><div aria-hidden="true" class="([^"]*)"/)).toBe(
      classesOf(frame, /<p class="([^"]*)"/).split(" ")[0],
    );
  });

  it("lays out the body column as PageFrame does", () => {
    expect(classesOf(skeleton, /<\/header><div aria-hidden="true" class="([^"]*)"/)).toBe(
      classesOf(frame, /<\/header><div class="([^"]*)"/),
    );
  });
});
