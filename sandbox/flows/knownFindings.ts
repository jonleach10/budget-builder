import type { ScreenName } from "./screenList.ts";
import type { Width } from "./widths.ts";

/**
 * The accessibility faults that were there when the scan was added. The scan fails
 * on a fault that isn't here, and on an entry that's no longer found, so these
 * lists only get shorter.
 */

/**
 * By screen and by axe's name for the rule, with the widths each is found at. The
 * first scan found nothing serious on any screen, so this one starts empty. An
 * entry reads `"Log In": { "button-name": ["phone"] }`.
 */
export const KNOWN_ON_SCREENS: Readonly<
  Partial<Record<ScreenName, Readonly<Record<string, readonly Width["name"][]>>>>
> = {};

/**
 * Where axe can't tell the contrast of some text, and its name for what's in the
 * way. These were checked by hand. An entry that's no longer found may stay.
 */
export const KNOWN_UNDECIDED: Readonly<Partial<Record<ScreenName, readonly string[]>>> = {
  // The percentages on the donut. donutLayout.ts has their contrast, slice by slice: 4.9 to 1 or more.
  Accounts: ["imgNode"],
  // All four are EmptyPanel. The grid behind it is a tint of 6%, and the text on it is the app's brightest two.
  Trips: ["bgGradient"],
  Recurring: ["bgGradient"],
  "Page Not Found": ["bgGradient"],
  "Test Error": ["bgGradient"],
};

/** Colors too faint on the glass. A color changes on every screen at once, so the owner decides. */
export const KNOWN_FAINT_COLORS: readonly string[] = [
  // On a badge in a card, at full glow. The design allows both there, and no screen has either yet.
  "color-ember-glow on the lightest glass",
  "color-deep-teal on the lightest glass",
];

/** Controls whose edge is too faint, so where one starts and ends is hard to see. The owner decides here too. */
export const KNOWN_FAINT_EDGES: readonly string[] = [
  // All four draw it with the hairline shadow. An error adds a faint ring, its text and its icon.
  "a field",
  "a field with an error",
  "a select",
  "an outlined button",
  // These two draw it with the `input` color.
  "a field on Log In",
  "Log Out",
];
