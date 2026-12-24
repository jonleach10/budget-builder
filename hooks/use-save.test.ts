import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/lib/actionResult";
import { NO_ANSWER } from "@/lib/outOfStep";
import { answerInTime } from "./use-save";

const saved: ActionResult = { ok: true, notice: "The row was saved." };

/** A save that answers when the test says so. */
function slowSave() {
  let answer: (result: ActionResult) => void = () => {};
  let fail: (error: unknown) => void = () => {};
  const reply = new Promise<ActionResult>((resolve, reject) => {
    answer = resolve;
    fail = reject;
  });
  return { reply, answer, fail };
}

describe("answerInTime", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives the save's own reply, and leaves no timer behind", async () => {
    const save = slowSave();
    const result = answerInTime(save.reply);
    await vi.advanceTimersByTimeAsync(29_000);
    save.answer(saved);

    await expect(result).resolves.toEqual(saved);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives a failure after 30 seconds with no reply, and a later reply can't change it", async () => {
    const save = slowSave();
    const result = answerInTime(save.reply);
    await vi.advanceTimersByTimeAsync(30_000);
    save.answer(saved);

    await expect(result).resolves.toBe(NO_ANSWER);
    expect(NO_ANSWER).toEqual({
      ok: false,
      message:
        "The server hasn't answered, so this change may still be saved. Reload the page to check.",
    });
  });

  it("lets a failed request through, for useServerAction to report", async () => {
    const save = slowSave();
    const result = answerInTime(save.reply);
    const lost = new TypeError("Failed to fetch");
    save.fail(lost);

    await expect(result).rejects.toBe(lost);
    expect(vi.getTimerCount()).toBe(0);
  });
});
