import { describe, expect, it } from "vitest";
import { clearSent } from "./clearSent";

describe("clearSent", () => {
  it("empties a field that still holds what was sent", () => {
    expect(clearSent("Pets")("Pets")).toBe("");
  });

  it("keeps text typed since", () => {
    expect(clearSent("Pets")("Travel")).toBe("Travel");
    expect(clearSent("Pets")("Pets and Vet")).toBe("Pets and Vet");
  });
});
