import type { ScreenName } from "./screenList.ts";
import type { Width } from "./widths.ts";

/**
 * The accessibility faults that were there when the scan was added, by screen
 * and by axe's name for the rule, with the widths each is found at. The scan
 * fails on a fault that isn't here, and on an entry that's no longer found, so
 * these lists only get shorter. #108 to #115 empty them, one screen at a time.
 */
export const KNOWN_ON_SCREENS: Readonly<
  Partial<Record<ScreenName, Readonly<Record<string, readonly Width["name"][]>>>>
> = {};

/** Colors too faint on the glass. A color changes on every screen at once, so the owner decides. */
export const KNOWN_FAINT_COLORS: readonly string[] = [];
