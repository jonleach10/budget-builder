import { afterEach, describe, expect, it, vi } from "vitest";
import { clickAndTime, interactionStages, type Stage } from "./clickTimer.ts";

type FakeNode = { textContent: string; getBoundingClientRect: () => { width: number; height: number } };

function node(text: string): FakeNode {
  return { textContent: text, getBoundingClientRect: () => ({ width: 100, height: 20 }) };
}

/**
 * Just enough of a page for clickAndTime: visible elements by selector, a clock,
 * and animation frames that run only when the test says so.
 */
function fakePage() {
  let now = 1_000;
  const frames: (() => void)[] = [];
  const screen = new Map<string, FakeNode[]>();
  const clicks = vi.fn();

  vi.stubGlobal("document", { querySelectorAll: (css: string) => screen.get(css) ?? [] });
  vi.stubGlobal("getComputedStyle", () => ({ visibility: "visible", display: "block" }));
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("location", { href: "http://127.0.0.1:3100/settings", pathname: "/settings" });
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) => frames.push(callback));

  return {
    element: { click: clicks } as unknown as Node,
    clicks,
    show(css: string, ...texts: string[]) {
      screen.set(css, texts.map(node));
    },
    /** Moves the clock on and runs the frame the page asked for. */
    frame(ms: number) {
      now += ms;
      frames.shift()?.();
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// As the bench's settings-add-category: the row shows at once, and the button
// reads Add Category again once the server's answer has landed.
const ADD_CATEGORY: Stage[] = [
  { metric: "shownMs", until: [{ visible: "tr", text: "Bench Category" }] },
  { metric: "settledMs", until: [{ visible: "button", text: "Add Category" }] },
];

describe("interactionStages", () => {
  const row = { visible: "tr", text: "Bench Category" };
  const answer = { visible: "button", text: "Add Category" };

  it("times a write's result, then the server's answer", () => {
    expect(interactionStages({ shown: [row], settled: [answer] })).toEqual([
      { metric: "shownMs", until: [row] },
      { metric: "settledMs", until: [answer] },
    ]);
  });

  it("times a click with no result shown first as settled alone", () => {
    expect(interactionStages({ settled: [{ url: "month=2026-11" }] })).toEqual([
      { metric: "settledMs", until: [{ url: "month=2026-11" }] },
    ]);
  });
});

describe("clickAndTime", () => {
  it("times the optimistic row and the server's answer apart", async () => {
    const page = fakePage();
    page.show("tr", "Dining", "Groceries");
    page.show("button", "Add Category");

    const timing = clickAndTime([page.element, ADD_CATEGORY, 5_000]);
    expect(page.clicks).toHaveBeenCalledTimes(1);

    // The click's first frame: the row shows, and the button waits.
    page.show("tr", "Dining", "Groceries", "Bench Category");
    page.show("button", "Adding...");
    page.frame(5);
    page.frame(16);
    page.frame(180);
    page.show("button", "Add Category");
    page.frame(16);

    expect(await timing).toEqual({ shownMs: 5, settledMs: 217 });
  });

  it("doesn't count a later stage from what showed before the click", async () => {
    const page = fakePage();
    // Add Category shows before the click, but the row hasn't yet.
    page.show("button", "Add Category");

    const timing = clickAndTime([page.element, ADD_CATEGORY, 5_000]);
    page.frame(16);
    page.show("tr", "Bench Category");
    page.show("button", "Adding...");
    page.frame(16);
    page.show("button", "Add Category");
    page.frame(200);

    expect(await timing).toEqual({ shownMs: 32, settledMs: 232 });
  });

  it("times two stages at the same frame when the answer lands before the row is drawn", async () => {
    const page = fakePage();
    const timing = clickAndTime([page.element, ADD_CATEGORY, 5_000]);
    page.show("tr", "Bench Category");
    page.show("button", "Add Category");
    page.frame(40);

    expect(await timing).toEqual({ shownMs: 40, settledMs: 40 });
  });

  it("gives NaN for a stage not met within the limit", async () => {
    const page = fakePage();
    const timing = clickAndTime([page.element, ADD_CATEGORY, 100]);
    page.show("tr", "Bench Category");
    page.show("button", "Adding...");
    page.frame(16);
    page.frame(100);

    const times = await timing;
    expect(times.shownMs).toBe(16);
    expect(times.settledMs).toBeNaN();
  });

  it("counts fewer from the click, as when a pair leaves the transfers list", async () => {
    const page = fakePage();
    page.show("section", "Same Amount Within 3 Days", "Same Amount Within 3 Days");
    const stages: Stage[] = [{ metric: "shownMs", until: [{ fewer: "section" }] }];

    const timing = clickAndTime([page.element, stages, 5_000]);
    page.frame(16);
    page.show("section", "Same Amount Within 3 Days");
    page.frame(16);

    expect(await timing).toEqual({ shownMs: 32 });
  });

  it("needs every text in one element", async () => {
    const page = fakePage();
    page.show("tr", "SAMPLE TAQUERIA Food & Drink", "SAMPLE DINER Dining");
    const stages: Stage[] = [
      { metric: "shownMs", until: [{ visible: "tr", text: ["SAMPLE TAQUERIA", "Dining"] }] },
    ];

    const timing = clickAndTime([page.element, stages, 5_000]);
    page.frame(16);
    page.show("tr", "SAMPLE TAQUERIA Dining", "SAMPLE DINER Dining");
    page.frame(16);

    expect(await timing).toEqual({ shownMs: 32 });
  });
});
