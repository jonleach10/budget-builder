/**
 * Import is for a laptop, and a phone gets a message in its place. The choice
 * is made in CSS from the device's main pointer, never the window's width, so
 * a laptop with a narrow window still gets the form, and nothing flashes while
 * the page loads.
 *
 * A mouse or trackpad (`pointer: fine`) gets the form. A touch screen as the
 * main pointer (`pointer: coarse`) gets the message. A device with no pointer
 * at all gets the form, since a keyboard can still choose files.
 */

/** Shows only on a touch screen. Pair it with the layout classes, never `flex`. */
export const SHOWN_ON_TOUCH = "hidden pointer-coarse:flex";

/** Shows everywhere but a touch screen. */
export const HIDDEN_ON_TOUCH = "pointer-coarse:hidden";
