import { describe, expect, it } from "vitest";
import { editAmount, withoutSent } from "./amountEdits";

describe("editAmount", () => {
  it("keeps only the categories the owner typed in", () => {
    const first = editAmount({}, "cat-dining", "100", ["200.00"]);
    const both = editAmount(first, "cat-gas", "90", ["150.00"]);

    expect(first).toEqual({ "cat-dining": "100" });
    expect(both).toEqual({ "cat-dining": "100", "cat-gas": "90" });
  });

  it("keeps a cleared amount as an edit, so a save stores 0", () => {
    expect(editAmount({}, "cat-dining", "", ["200.00"])).toEqual({
      "cat-dining": "",
    });
  });

  it.each([
    ["a blank field typed in and emptied", "1", "", ""],
    ["a blank field left with a space", "1", " ", ""],
    ["an amount typed back as it was", "20", "200.00", "200.00"],
  ])("drops the edit for %s", (_, typed, putBack, shown) => {
    const edits = editAmount({ "cat-gas": "90" }, "cat-dining", typed, [shown]);

    expect(editAmount(edits, "cat-dining", putBack, [shown])).toEqual({
      "cat-gas": "90",
    });
  });

  it("keeps text typed back to the old amount while a new one is saving", () => {
    // 200.00 is stored, and 100.00 shows until the server answers.
    const shown = ["200.00", "100.00"];

    expect(editAmount({ "cat-dining": "100" }, "cat-dining", "200.00", shown)).toEqual({
      "cat-dining": "200.00",
    });
  });
});

describe("withoutSent", () => {
  it("clears the edits that were sent and haven't changed since", () => {
    const sent = { "cat-dining": "100", "cat-gas": "" };

    expect(withoutSent(sent, sent)).toEqual({});
  });

  it("keeps an amount typed during the save", () => {
    expect(
      withoutSent({ "cat-dining": "100", "cat-gas": "90" }, { "cat-dining": "100" }),
    ).toEqual({ "cat-gas": "90" });
  });

  it("keeps a sent amount that was changed again during the save", () => {
    expect(
      withoutSent({ "cat-dining": "110" }, { "cat-dining": "100" }),
    ).toEqual({ "cat-dining": "110" });
  });
});
