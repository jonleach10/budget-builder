import { describe, expect, it } from "vitest";
import { loadLimit, loadVerdict } from "./load.ts";

describe("loadVerdict", () => {
  it("lets the runs worth keeping start, and stops the noisy one, on a 10-core Mac", () => {
    // Load averages the earlier results started at (bench/results).
    for (const load of [1.6, 3.88, 3.92, 4.33]) {
      expect(loadVerdict(load, 10, null).busy).toBe(false);
    }
    const noisy = loadVerdict(24.09, 10, null);
    expect(noisy.busy).toBe(true);
    expect(noisy.message).toContain("24.09");
    expect(noisy.message).toContain("--allow-busy");
  });

  it("takes the limit from --max-load when given", () => {
    expect(loadVerdict(5, 10, 4).busy).toBe(true);
    expect(loadVerdict(5, 10, 8).busy).toBe(false);
    expect(loadVerdict(4, 10, 4).busy).toBe(false);
  });

  it("scales the default with the cores, and never goes under 1", () => {
    expect(loadLimit(10, null)).toBe(6);
    expect(loadLimit(16, null)).toBe(9.6);
    expect(loadLimit(1, null)).toBe(1);
  });
});
