import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { licenseOf, licensesText, packagesIn } from "./licenses";

const PAGES = ["demo/app/layout.tsx", "demo/app/import/page.tsx", "demo/app/review/page.tsx"];

describe("the demo's licenses", () => {
  it("name what the pages import, what those bring, and what Next and the style sheet carry in", () => {
    const names = packagesIn(PAGES);
    // From an import, from a package's own list, from Next, and from the style sheet.
    expect(names).toEqual(expect.arrayContaining(["lucide-react", "react-remove-scroll", "scheduler", "tailwindcss"]));
    expect(names.filter((name) => /supabase|sentry|@types/.test(name))).toEqual([]);
  });

  it("give each text once, under every name it covers", () => {
    const sections = licensesText(PAGES).split(/\n-{80}\n/).slice(1);
    for (const section of sections) {
      expect(section, section.slice(0, 80)).toMatch(/Permission is hereby granted|Permission to use, copy|Apache License/);
      expect(section, section.slice(0, 80)).toMatch(/Copyright|©|APPENDIX/i);
    }
    const all = sections.join("\n");
    for (const name of [...packagesIn(PAGES), "Inter, Space Grotesk and JetBrains Mono", "core-js", "object-assign", "whatwg-fetch", "Node.js"]) {
      expect(all.split("\n").filter((line) => line.startsWith(name.replace("next/dist/compiled/", ""))).length, name).toBeGreaterThan(0);
    }
    const texts = sections.map((section) => section.trim().split("\n\n").slice(1).join("\n\n"));
    expect(new Set(texts).size).toBe(texts.length);
  });

  it("stop the build for a package with no text", () => {
    expect(licenseOf("react-remove-scroll-bar")).toContain("Anton Korzunov");
    expect(() => licenseOf("next/dist")).toThrow("has no license text");
  });

  it("were looked up by hand for these, so look again when one of them changes", () => {
    const next = JSON.parse(readFileSync("node_modules/next/package.json", "utf8"));
    // What Next carries into a page: IN_NEXT, and what NO_PACKAGE says is in its files.
    expect(next.version).toBe("16.5.3");

    const styles = readFileSync("app/globals.css", "utf8");
    const named = [...styles.matchAll(/^@(?:import|plugin) "([^"]+)"/gm)].map(([, name]) => name);
    expect(named).toEqual(["tailwindcss", "tailwindcss-animate", "tw-animate-css"]);
    expect(packagesIn(PAGES)).toEqual(expect.arrayContaining(named));

    const layout = readFileSync("demo/app/layout.tsx", "utf8");
    expect(layout).toContain('import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";');
  });
});
