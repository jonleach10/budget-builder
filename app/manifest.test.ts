import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { routeFor } from "@/features/auth/routeFor";
import manifest from "./manifest";

/** A PNG's width and height, from its first bytes. */
function sizeOf(file: string): string {
  const bytes = readFileSync(file);
  expect(bytes.toString("latin1", 1, 4), file).toBe("PNG");
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

describe("the app's name and icons", () => {
  const app = manifest();

  it("opens on the Overview, in a window of its own", () => {
    expect(app).toMatchObject({ start_url: "/overview", scope: "/", display: "standalone" });
    expect(routeFor("/overview", "signed-in")).toBeNull();
  });

  it.each(app.icons ?? [])("has $src at the size it names", ({ src, sizes }) => {
    expect(sizeOf(`public${src}`)).toBe(sizes);
  });

  it("uses the page's own background", () => {
    const [, background] = /--background: (#[0-9a-f]{6});/.exec(readFileSync("app/globals.css", "utf8")) ?? [];

    expect(app.background_color).toBe(background);
    expect(app.theme_color).toBe(background);
  });
});
