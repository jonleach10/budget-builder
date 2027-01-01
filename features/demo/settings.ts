/** What the demo's owner may want to turn round, in one place. */

/**
 * The demo's day is never earlier in a month than this, so the month on screen has
 * rows in it even when someone opens the demo on the 1st.
 */
export const EARLIEST_DAY = 20;

/** How many days of statements wait for the sample import. */
export const DAYS_TO_IMPORT = 10;

/** Over how many months the sample data goes, the current one included. */
export const MONTHS = 12;

/** The screens the demo has so far, by address. The sidebar lists only these. */
export const SCREENS: readonly string[] = ["/", "/budget", "/transactions"];

export const CODE_URL = "https://github.com/jonleach10/budget-builder";
