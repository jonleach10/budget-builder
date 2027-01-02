import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { firstPixel } from "./pixel.ts";

function chunk(name: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  // The reader skips checksums, so these are left empty.
  return Buffer.concat([length, Buffer.from(name, "latin1"), data, Buffer.alloc(4)]);
}

/** One pixel, in the form a screenshot has. Kind 2 is solid, and 6 has an alpha too. */
function png(pixel: readonly number[], { depth = 8, kind = 2, split = false } = {}): Buffer {
  const header = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, depth, kind, 0, 0, 0]);
  const data = deflateSync(Buffer.from([1, ...pixel]));
  const parts = split ? [data.subarray(0, 3), data.subarray(3)] : [data];
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("sRGB", Buffer.from([0])),
    ...parts.map((part) => chunk("IDAT", part)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

describe("firstPixel", () => {
  const CANVAS = { red: 5, green: 6, blue: 15, alpha: 1 };

  it("reads a screenshot's color, with or without an alpha", () => {
    expect(firstPixel(png([5, 6, 15]))).toEqual(CANVAS);
    expect(firstPixel(png([5, 6, 15, 255], { kind: 6 }))).toEqual(CANVAS);
  });

  it("reads pixels stored in more than one piece", () => {
    expect(firstPixel(png([5, 6, 15], { split: true }))).toEqual(CANVAS);
  });

  it.each([{ kind: 3 }, { kind: 0 }, { depth: 16 }])("refuses %j, rather than guess", (form) => {
    expect(() => firstPixel(png([5, 6, 15], form))).toThrow("Only a PNG");
  });
});
