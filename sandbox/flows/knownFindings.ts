import type { ScreenName } from "./screenList.ts";
import type { Width } from "./widths.ts";

/**
 * The accessibility faults that were there when the scan was added, by screen
 * and by axe's name for the rule, with the widths each is found at. The scan
 * fails on a fault that isn't here, and on an entry that's no longer found, so
 * these lists only get shorter. The first scan found nothing serious on any screen,
 * so this one starts empty. An entry reads `"Log In": { "button-name": ["phone"] }`.
 */
export const KNOWN_ON_SCREENS: Readonly<
  Partial<Record<ScreenName, Readonly<Record<string, readonly Width["name"][]>>>>
> = {};

/** Colors too faint on the glass. A color changes on every screen at once, so the owner decides. */
export const KNOWN_FAINT_COLORS: readonly string[] = [
  // The edge of a text field and of an outlined button: where a field starts and ends is hard to see.
  "input on the darkest glass",
  "input on the lightest glass",
  // "Under budget" green on a badge at the top of a card. The design allows it, and no screen has one yet.
  "color-deep-teal on the lightest glass",
];
