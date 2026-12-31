import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  asksForReload,
  isOutOfStep,
  markOutOfStep,
  messageForRead,
  NO_ANSWER,
  RELOAD_FIRST,
} from "./outOfStep";

/** A reply that arrives, or is lost for good, when the test says so. */
function lateReply() {
  let arrive: () => void = () => {};
  let lose: () => void = () => {};
  const reply = new Promise<void>((resolve, reject) => {
    arrive = resolve;
    lose = () => reject(new TypeError("Failed to fetch"));
  });
  return { reply, arrive, lose };
}

const settled = () => new Promise((done) => setImmediate(done));

describe("a page with a save that got no answer", () => {
  const address = { pathname: "/rules" };

  beforeEach(() => {
    address.pathname = "/rules";
    vi.stubGlobal("window", { location: address });
  });

  // Other test files share this module, so each test leaves it in step.
  afterEach(async () => {
    const last = lateReply();
    markOutOfStep("/rules", last.reply);
    last.arrive();
    await settled();
    vi.unstubAllGlobals();
  });

  it("starts in step", () => {
    expect(isOutOfStep()).toBe(false);
  });

  it("is out of step until the late reply arrives", async () => {
    const save = lateReply();
    markOutOfStep("/rules", save.reply);
    expect(isOutOfStep()).toBe(true);

    save.arrive();
    await settled();
    expect(isOutOfStep()).toBe(false);
  });

  // The page never learned what became of the change, so it still has to reload.
  it("stays out of step when the late reply fails", async () => {
    const save = lateReply();
    markOutOfStep("/rules", save.reply);
    save.lose();
    await settled();
    expect(isOutOfStep()).toBe(true);
  });

  it("leaves the other pages in step", () => {
    markOutOfStep("/rules", lateReply().reply);
    address.pathname = "/settings";
    expect(isOutOfStep()).toBe(false);
  });

  it("waits for the last reply when two are late", async () => {
    const [first, second] = [lateReply(), lateReply()];
    markOutOfStep("/rules", first.reply);
    markOutOfStep("/rules", second.reply);

    first.arrive();
    await settled();
    expect(isOutOfStep()).toBe(true);

    second.arrive();
    await settled();
    expect(isOutOfStep()).toBe(false);
  });
});

describe("asksForReload", () => {
  it("is true for the two messages that need the page reloaded", () => {
    expect(asksForReload(NO_ANSWER.message)).toBe(true);
    expect(asksForReload(RELOAD_FIRST.message)).toBe(true);
    expect(asksForReload("The rule wasn't saved. Try again.")).toBe(false);
  });

  it("is true for a read with no answer, which claims nothing about a change", () => {
    for (const { message } of [NO_ANSWER, RELOAD_FIRST]) {
      const shown = messageForRead(message);
      expect(asksForReload(shown)).toBe(true);
      expect(shown).not.toMatch(/change|saved/);
    }
    expect(messageForRead("The payments can't be loaded.")).toBe("The payments can't be loaded.");
  });

  it("never says a change that wasn't sent may be saved", () => {
    expect(RELOAD_FIRST.message).toBe(
      "This change wasn't saved, because the server hasn't answered an earlier one. Reload the page, then try again.",
    );
  });
});
