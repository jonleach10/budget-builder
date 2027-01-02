import { inflateSync } from "node:zlib";
import type { Color } from "./contrast.ts";

const SIGNATURE_BYTES = 8;
/** A chunk's length and its name come before its data, and a checksum after it. */
const CHUNK_HEAD = 8;
const CHECKSUM = 4;

/** The bytes in every chunk with this name, in order. */
function chunks(png: Buffer, name: string): Buffer {
  const found: Buffer[] = [];
  for (let at = SIGNATURE_BYTES; at < png.length; ) {
    const start = at + CHUNK_HEAD;
    const end = start + png.readUInt32BE(at);
    if (png.toString("latin1", at + 4, start) === name) found.push(png.subarray(start, end));
    at = end + CHECKSUM;
  }
  return Buffer.concat(found);
}

/**
 * The color of a screenshot's top left pixel. A PNG stores each pixel as the
 * difference from its neighbors, and the first has none, so its bytes are the
 * color itself. They follow one byte that names the kind of difference.
 */
export function firstPixel(png: Buffer): Color {
  const [depth, kind] = chunks(png, "IHDR").subarray(8, 10);
  const solidOrNot = kind === 2 || kind === 6;
  if (depth !== 8 || !solidOrNot) throw new Error("Only a PNG with 8 bits for each of red, green and blue is known.");

  const [red, green, blue] = inflateSync(chunks(png, "IDAT")).subarray(1, 4);
  return { red, green, blue, alpha: 1 };
}
