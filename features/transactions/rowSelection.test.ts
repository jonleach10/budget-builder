import { describe, expect, it } from "vitest";
import { selectedLines, selectionIn, withSelected, without } from "./rowSelection";
import type { TransactionLine } from "./transactionsScreenData";

/** Only what a selection looks at. */
const line = (id: string, type: TransactionLine["type"] = "spending") =>
  ({ id, type }) as TransactionLine;

const idsOf = (lines: readonly TransactionLine[]) => lines.map(({ id }) => id);

describe("the selected rows", () => {
  it("are added and taken away one at a time", () => {
    const one = withSelected(new Set(), "a", true);
    const two = withSelected(one, "b", true);

    expect([...two]).toEqual(["a", "b"]);
    expect([...withSelected(two, "a", false)]).toEqual(["b"]);
    // What's on screen compares sets to know whether to draw again, so each is a new one.
    expect([...one]).toEqual(["a"]);
  });

  it("are only the ones on screen, in its order, and come back when a filter goes", () => {
    const ids = new Set(["c", "a"]);

    expect(idsOf(selectedLines([line("a"), line("b"), line("c")], ids))).toEqual(["a", "c"]);
    expect(idsOf(selectedLines([line("b"), line("c")], ids))).toEqual(["c"]);
    expect(selectedLines([], ids)).toEqual([]);
  });

  it("keep the ones that a search hid when the rest were saved", () => {
    const ids = new Set(["hotel", "flight"]);

    expect([...without(ids, [line("flight")])]).toEqual(["hotel"]);
    expect([...ids]).toEqual(["hotel", "flight"]);
  });

  it("leave out a row that was split after it was selected", () => {
    expect(idsOf(selectedLines([line("a", "split"), line("b", null)], new Set(["a", "b"])))).toEqual(["b"]);
  });

  it("stay in their month, and another one starts with none", () => {
    const july = { month: "2026-07", ids: new Set(["a"]) };

    expect(selectionIn(july, "2026-07")).toBe(july);
    const august = selectionIn(july, "2026-08");
    expect(august).toEqual({ month: "2026-08", ids: new Set() });
    // Back in July, what was selected before is gone too.
    expect(selectionIn(august, "2026-07").ids.size).toBe(0);
  });
});
