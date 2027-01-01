import { createElement, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BudgetScreen, type BudgetActions } from "./BudgetScreen";
import type { BudgetScreenData } from "./budgetScreenData";
import type { OverviewScreenData } from "./overviewScreenData";
import { VIEW_LABELS, VIEWS, viewsFor, type BudgetView } from "./screenParams";
import { BudgetViews, OverviewViews } from "./ScreenViews";

vi.mock("@/hooks/use-server-action", () => ({
  useServerAction: () => ({ pending: false, run: vi.fn() }),
}));

/** The address the browser shows, or null outside the router (the server's view stands). */
const address = vi.hoisted(() => ({ search: null as URLSearchParams | null }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => address.search,
  useRouter: () => ({ prefetch: vi.fn(), push: vi.fn() }),
}));

afterEach(() => {
  address.search = null;
});

const MONTH = "2026-10";
const ACTIONS: BudgetActions = { saveBudget: vi.fn(), copyMonth: vi.fn() };

/** A screen per view, each saying which view it is, so the shown one can be told apart. */
function overviewScreens(views: readonly BudgetView[]) {
  return Object.fromEntries(
    views.map((view): [BudgetView, OverviewScreenData] => [
      view,
      {
        status: "empty",
        subtitle: `Subtitle for ${view}.`,
        title: "No Statements Imported Yet",
        text: "Spending, income and the 12-month trend appear after the first import.",
      },
    ]),
  );
}

function budgetScreens(views: readonly BudgetView[]) {
  return Object.fromEntries(
    views.map((view): [BudgetView, BudgetScreenData] => [
      view,
      { status: "no-rate", subtitle: `Subtitle for ${view}.`, message: "No rate." },
    ]),
  );
}

const shownView = (html: string) =>
  VIEWS.filter((view) => html.includes(`Subtitle for ${view}.`));

type SlotsElement = ReactElement<{
  slots: Partial<Record<BudgetView, ReactElement<{ params: { view: BudgetView } }>>>;
}>;

describe.each([
  ["OverviewViews", OverviewViews, overviewScreens, "/"],
  ["BudgetViews", BudgetViews, budgetScreens, "/budget"],
] as const)("%s", (_name, Views, screensFor, path) => {
  const render = (view: BudgetView, views: readonly BudgetView[] = VIEWS) =>
    renderToStaticMarkup(
      createElement(Views as typeof OverviewViews, {
        month: MONTH,
        view,
        views,
        screens: screensFor(views) as Record<BudgetView, OverviewScreenData>,
      }),
    );

  it.each(VIEWS)("shows only the view the address names, %s", (view) => {
    const html = render(view);

    expect(shownView(html)).toEqual([view]);
    expect(html).toMatch(
      new RegExp(`aria-current="page"[^>]*>${VIEW_LABELS[view]}<`),
    );
  });

  it("follows the browser's address once it changes, as after Back", () => {
    address.search = new URLSearchParams({ month: MONTH, view: "combined" });

    expect(shownView(render("us"))).toEqual(["combined"]);
  });

  it("reads the browser's address as the server does: a repeated view falls back to US", () => {
    address.search = new URLSearchParams([
      ["view", "germany"],
      ["view", "combined"],
    ]);

    expect(shownView(render("us"))).toEqual(["us"]);
  });

  it("builds a screen for every view from the one load, so a switch fetches nothing", () => {
    const element = (Views as typeof OverviewViews)({
      month: MONTH,
      view: "us",
      views: VIEWS,
      screens: screensFor(VIEWS) as Record<BudgetView, OverviewScreenData>,
    }) as SlotsElement;

    const { slots } = element.props;
    expect(Object.keys(slots)).toEqual([...VIEWS]);
    for (const view of VIEWS) {
      const slot = slots[view];
      expect(isValidElement(slot) && slot.props.params.view).toBe(view);
    }
  });

  it("has US Only's one view, with no switcher, and keeps an old Germany address on US", () => {
    address.search = new URLSearchParams({ view: "germany" });
    const html = render("us", viewsFor("us-only"));

    expect(shownView(html)).toEqual(["us"]);
    expect(html).not.toContain('aria-label="Budget view"');
  });

  it("keeps each view a link to its own address, for a new tab or a shared link", () => {
    const html = render("us");

    for (const view of VIEWS) {
      expect(html).toContain(`href="${path}?month=${MONTH}&amp;view=${view}"`);
    }
  });
});

describe("the views' keys", () => {
  const slotsOf = (element: unknown) => (element as SlotsElement).props.slots;

  it("start each Budget view and month fresh, as when each was its own page", () => {
    const slots = slotsOf(
      BudgetViews({
        month: MONTH,
        view: "us",
        views: VIEWS,
        screens: budgetScreens(VIEWS),
        actions: ACTIONS,
      }),
    );

    expect(VIEWS.map((view) => slots[view]?.key)).toEqual([
      `${MONTH}:us`,
      `${MONTH}:germany`,
      `${MONTH}:combined`,
    ]);
  });

  it("give each Budget view its own screen, so a save shown as sent in one view resets on a switch", () => {
    // Save Budget's optimistic amounts live in BudgetScreen's state. React keeps
    // state only for an element of the same type and key, so a view that differs
    // in either starts from the server's screen, never another view's pending save.
    const slots = slotsOf(
      BudgetViews({
        month: MONTH,
        view: "us",
        views: VIEWS,
        screens: budgetScreens(VIEWS),
        actions: ACTIONS,
      }),
    );

    for (const view of VIEWS) expect(slots[view]?.type).toBe(BudgetScreen);
    const identities = VIEWS.map((view) => slots[view]?.key);
    expect(new Set(identities).size).toBe(VIEWS.length);
  });

  it("share one key on Overview, so a switch keeps the trend's table open, as before", () => {
    const slots = slotsOf(
      OverviewViews({
        month: MONTH,
        view: "us",
        views: VIEWS,
        screens: overviewScreens(VIEWS),
      }),
    );

    expect(new Set(VIEWS.map((view) => slots[view]?.key))).toEqual(
      new Set(["overview"]),
    );
  });
});
