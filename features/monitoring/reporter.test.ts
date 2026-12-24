import { describe, expect, it, vi } from "vitest";
import { FxError } from "@/features/fx/errors";
import { StatementError } from "@/features/import/errors";
import { reporterTo } from "./reporter";

describe("reporterTo", () => {
  it("passes on a failure the table marks as reported, as it is", () => {
    const send = vi.fn();
    const failure = new FxError("request-failed");

    reporterTo(send)(failure);

    expect(send.mock.calls).toEqual([[failure]]);
  });

  it("keeps back one the owner can put right", () => {
    const send = vi.fn();

    reporterTo(send)(new StatementError("no-rows"));

    expect(send).not.toHaveBeenCalled();
  });

  it("never throws, so a report that can't be sent changes nothing on screen", () => {
    const report = reporterTo(() => {
      throw new Error("can't be sent");
    });

    expect(() => report(new FxError("request-failed"))).not.toThrow();
  });
});
