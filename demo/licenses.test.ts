import { describe, expect, it } from "vitest";
import { licenseOf, licensesText, packagesIn } from "./licenses";

const PAGES = ["demo/app/layout.tsx", "demo/app/import/page.tsx", "demo/app/review/page.tsx"];

describe("the demo's licenses", () => {
  it("name what the pages import, what those bring, and what Next and the style sheet carry in", () => {
    const names = packagesIn(PAGES);
    // From an import, from a package's own list, from Next, and from the style sheet.
    expect(names).toEqual(expect.arrayContaining(["lucide-react", "@floating-ui/dom", "scheduler", "tailwindcss"]));
    expect(names.filter((name) => /supabase|sentry|@types/.test(name))).toEqual([]);
  });

  it("give each text once, under every name it covers", () => {
    const sections = licensesText(PAGES).split(/\n-{80}\n/).slice(1);
    for (const section of sections) {
      expect(section, section.slice(0, 80)).toMatch(/Permission is hereby granted|Permission to use, copy|Apache License/);
      expect(section, section.slice(0, 80)).toMatch(/Copyright|©|APPENDIX/i);
    }
    const all = sections.join("\n");
    for (const name of [...packagesIn(PAGES), "Inter, Space Grotesk and JetBrains Mono", "core-js"]) {
      expect(all.split("\n").filter((line) => line.startsWith(name.replace("next/dist/compiled/", ""))).length, name).toBeGreaterThan(0);
    }
    const texts = sections.map((section) => section.trim().split("\n\n").slice(1).join("\n\n"));
    expect(new Set(texts).size).toBe(texts.length);
  });

  it("stop the build for a package with no text", () => {
    expect(licenseOf("react-remove-scroll-bar")).toContain("Anton Korzunov");
    expect(() => licenseOf("next/dist")).toThrow("has no license text");
  });
});
