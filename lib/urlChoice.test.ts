import { describe, expect, it, vi } from "vitest";
import { asAddressed, choose, chooseOnClick, heldChoice, onThisPage, type HeldChoice } from "./urlChoice";

type View = "us" | "germany" | "combined";

const hrefOf = (view: View) => `/budget?month=2026-12&view=${view}`;

function click(extra: Partial<Parameters<typeof chooseOnClick>[0]> = {}) {
  return {
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented: false,
    preventDefault: vi.fn(),
    ...extra,
  };
}

describe("heldChoice", () => {
  it("keeps the screen's choice while the address hasn't changed another way", () => {
    const held: HeldChoice<View> = { fromUrl: "us", chosen: "germany" };

    expect(heldChoice(held, "us")).toBe(held);
  });

  it("takes the address's choice after Back, a link or a reload", () => {
    const held: HeldChoice<View> = { fromUrl: "germany", chosen: "germany" };

    expect(heldChoice(held, "us")).toEqual({ fromUrl: "us", chosen: "us" });
  });

  it("settles on the pushed choice once the router's address catches up", () => {
    const pushed: HeldChoice<View> = { fromUrl: "us", chosen: "combined" };

    expect(heldChoice(pushed, "combined")).toEqual({
      fromUrl: "combined",
      chosen: "combined",
    });
  });
});

describe("asAddressed", () => {
  it("drops a choice whose address the router hadn't taken in when Back came", () => {
    const pushed: HeldChoice<View> = { fromUrl: "germany", chosen: "combined" };

    expect(asAddressed(pushed, "germany")).toEqual({ fromUrl: "germany", chosen: "germany" });
  });

  it("goes by the browser's address, whatever the router's copy still says", () => {
    const behind: HeldChoice<View> = { fromUrl: "germany", chosen: "us" };
    const back = asAddressed(behind, "combined");

    expect(back).toEqual({ fromUrl: "germany", chosen: "combined" });
    // The router's copy hasn't changed yet, so it doesn't take the choice back.
    expect(heldChoice(back, "germany")).toBe(back);
  });

  it("changes nothing when the address names what's shown", () => {
    const held: HeldChoice<View> = { fromUrl: "combined", chosen: "combined" };

    expect(asAddressed(held, "combined")).toBe(held);
  });
});

describe("choose", () => {
  it("shows the choice at once and pushes its address, as the link did", () => {
    const setHeld = vi.fn();
    const history = { pushState: vi.fn() };

    choose({ fromUrl: "us", chosen: "us" }, "germany", setHeld, hrefOf, history);

    expect(setHeld).toHaveBeenCalledWith({ fromUrl: "us", chosen: "germany" });
    expect(history.pushState).toHaveBeenCalledExactlyOnceWith(
      null,
      "",
      "/budget?month=2026-12&view=germany",
    );
  });

  it("does nothing for the choice already shown", () => {
    const setHeld = vi.fn();
    const history = { pushState: vi.fn() };

    choose({ fromUrl: "us", chosen: "combined" }, "combined", setHeld, hrefOf, history);

    expect(setHeld).not.toHaveBeenCalled();
    expect(history.pushState).not.toHaveBeenCalled();
  });
});

describe("chooseOnClick", () => {
  it("shows a plain click's choice in place, so the link doesn't navigate", () => {
    const event = click();
    const pick = vi.fn();

    expect(chooseOnClick(event, pick)).toBe(true);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(pick).toHaveBeenCalledOnce();
  });

  it.each([
    ["Command", { metaKey: true }],
    ["Control", { ctrlKey: true }],
    ["Shift", { shiftKey: true }],
    ["Option", { altKey: true }],
    ["the middle button", { button: 1 }],
    ["a click already handled", { defaultPrevented: true }],
  ])("leaves a click with %s to the browser", (_name, extra) => {
    const event = click(extra);
    const pick = vi.fn();

    expect(chooseOnClick(event, pick)).toBe(false);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(pick).not.toHaveBeenCalled();
  });
});

describe("the address of the open page", () => {
  it.each([
    ["the app's own path", "/budget?month=2026-12&view=germany", "/budget", "/budget?month=2026-12&view=germany"],
    ["a page in a folder of its site", "/budget?view=germany", "/demos/budget-builder/budget", "/demos/budget-builder/budget?view=germany"],
    ["the first page in a folder", "/?view=us", "/demos/budget-builder", "/demos/budget-builder?view=us"],
    ["a choice that the address leaves out", "/review", "/demos/budget-builder/review", "/demos/budget-builder/review"],
  ])("keeps %s", (_what, href, pathname, address) => {
    expect(onThisPage(href, pathname)).toBe(address);
  });
});
