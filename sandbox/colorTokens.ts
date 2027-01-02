import type { Finding } from "./accessibility.ts";
import { type Color, contrastRatio } from "./contrast.ts";

/**
 * The colors in app/globals.css that draw text, an icon or a focus ring, and how far each has
 * to stand out (WCAG 2.2, 1.4.3 and 1.4.11). Body text sets the bar for every
 * text color, because no color is kept for large text, which needs only 3.
 *
 * The names are written without their two dashes. Tailwind reads this file too,
 * and a whole name here would add an unused color to the app's stylesheet.
 */
const USES = {
  text: {
    called: "body text",
    needs: 4.5,
    tokens: [
      "foreground",
      "card-foreground",
      "popover-foreground",
      "primary-foreground",
      "secondary-foreground",
      "muted-foreground",
      "accent-foreground",
      "sidebar-foreground",
      "sidebar-primary-foreground",
      "sidebar-accent-foreground",
      "color-ice-highlight",
      "color-frost-glow",
      "color-moon-mist",
      "color-fog-veil",
      "color-ember-glow",
      "color-deep-teal",
    ],
  },
  // Signal blue marks information with an icon. The words beside it have a text color.
  icon: { called: "an icon", needs: 3, tokens: ["color-signal-blue"] },
  focus: { called: "a focus ring", needs: 3, tokens: ["ring", "sidebar-ring"] },
} as const;

/** Every color measured. */
export const TOKENS: readonly string[] = Object.values(USES).flatMap(({ tokens }) => [...tokens]);

/**
 * The rest of the colors. `input` and `destructive` are for the edges of controls, and
 * most controls draw theirs with a shadow that has a color of its own. So A11Y-03
 * measures the controls themselves. Then come lines between things and the edge of
 * Import's drop area, whose Choose Files button does the same job. They have nothing
 * to meet. Last are what text is drawn on, and the charts' own colors.
 */
export const NOT_MEASURED: readonly string[] = [
  "input",
  "destructive",
  "border",
  "sidebar-border",
  "color-glass-edge",
  "background",
  "card",
  "popover",
  "primary",
  "secondary",
  "muted",
  "accent",
  "sidebar",
  "sidebar-primary",
  "sidebar-accent",
  "color-blueprint-blue",
  "color-frost-wash",
  "color-qr-plate",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
];

export type Surface = { name: string; color: Color };

/** The colors too faint on a surface. A token the page doesn't have is left out, because nothing can use it. */
export function faintTokens(colors: ReadonlyMap<string, Color>, surfaces: readonly Surface[]): Finding[] {
  return Object.values(USES).flatMap(({ called, needs, tokens }) =>
    tokens.flatMap((token) => {
      const color = colors.get(token);
      if (color === undefined) return [];
      return surfaces
        .map((surface) => ({ name: surface.name, ratio: contrastRatio(color, surface.color) }))
        .filter(({ ratio }) => ratio < needs)
        .map(({ name, ratio }) => ({
          rule: `${token} on the ${name}`,
          says: `It's ${ratio.toFixed(2)} to 1, and ${called} needs ${needs} to 1.`,
          elements: [],
        }));
    }),
  );
}
