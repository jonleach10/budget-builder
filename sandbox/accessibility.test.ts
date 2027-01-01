import { describe, expect, it } from "vitest";
import { type Finding, problemsOn, seriousFindings } from "./accessibility.ts";

const WHERE = "Budget on a phone";

function finding(rule: string, elements = ["button: <button></button>."]): Finding {
  return { rule, says: "Buttons must have a name (critical).", elements };
}

describe("seriousFindings", () => {
  const violation = (id: string, impact: string | null) => ({
    id,
    impact,
    help: "Buttons must have a name",
    helpUrl: "https://example.invalid/button-name",
    nodes: [{ target: ["main", "button"], html: "<button\n  type='button'>", failureSummary: "Fix this:\n  No name" }],
  });

  it("keeps serious and critical faults, and leaves the rest", () => {
    const found = seriousFindings([
      violation("a", "critical"),
      violation("b", "serious"),
      violation("c", "moderate"),
      violation("d", "minor"),
      violation("e", null),
    ]);
    expect(found.map(({ rule }) => rule)).toEqual(["a", "b"]);
  });

  it("says what's wrong, and on which element", () => {
    expect(seriousFindings([violation("button-name", "critical")])).toEqual([
      {
        rule: "button-name",
        says: "Buttons must have a name (critical). https://example.invalid/button-name",
        elements: ["main button: <button type='button'>. Fix this: No name"],
      },
    ]);
  });
});

describe("problemsOn", () => {
  it("finds none when a screen has no faults and none are known", () => {
    expect(problemsOn(WHERE, [], [])).toEqual([]);
  });

  it("finds none when the faults are the known ones, in any order", () => {
    expect(problemsOn(WHERE, [finding("a"), finding("b")], ["b", "a"])).toEqual([]);
  });

  it("fails on a fault that isn't known, and says what, where and what to do", () => {
    expect(problemsOn(WHERE, [finding("a"), finding("button-name")], ["a"])).toEqual([
      [
        "Budget on a phone: button-name is a new fault. Buttons must have a name (critical).",
        "  On button: <button></button>.",
        "  Fix it. sandbox/flows/knownFindings.ts is only for faults that were there before the scan was.",
      ].join("\n"),
    ]);
  });

  it("fails on a known fault that's gone, and says to take it off the list", () => {
    expect(problemsOn(WHERE, [], ["button-name"])).toEqual([
      "Budget on a phone: button-name is on the known list, and isn't found any more. Take it off sandbox/flows/knownFindings.ts, so it can't come back.",
    ]);
  });

  it("gives both when one fault took another's place", () => {
    expect(problemsOn(WHERE, [finding("new")], ["old"])).toHaveLength(2);
  });

  it("prints the first three elements, and counts the others", () => {
    const [problem] = problemsOn(WHERE, [finding("a", ["1", "2", "3", "4", "5"])], []);
    expect(problem).toContain("  On 1\n  On 2\n  On 3\n  And 2 more.\n");
    expect(problem).not.toContain("On 4");
  });
});
