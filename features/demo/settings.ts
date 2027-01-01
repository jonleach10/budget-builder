/** What the demo's owner may want to turn round, in one place. */

/** The folder on the portfolio's site that the built demo is put in. Every address starts with it. */
export const BASE_PATH = "/demos/budget-builder";

/** How many days of statements wait for the sample import. */
export const DAYS_TO_IMPORT = 10;

/** Over how many months the sample data goes, the one on screen first included. */
export const MONTHS = 12;

/** The screens the demo has so far, by address. The sidebar lists only these. */
export const SCREENS: readonly string[] = ["/", "/budget", "/transactions", "/review", "/import"];

export const CODE_URL = "https://github.com/jonleach10/budget-builder";
