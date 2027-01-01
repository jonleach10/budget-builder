/**
 * A choice a screen shows from data it already holds, such as a view or a tab,
 * kept in the address so Back, a reload and a shared link still show it.
 *
 * The screen holds the choice, because the router's copy of the address can lag
 * a pushState, and takes it from the address again only when the address changes
 * another way: Back, a link or a reload.
 */
export type HeldChoice<Choice> = { fromUrl: Choice; chosen: Choice };

/** What to show now, given what the address says. */
export function heldChoice<Choice>(
  held: HeldChoice<Choice>,
  fromUrl: Choice,
): HeldChoice<Choice> {
  return held.fromUrl === fromUrl ? held : { fromUrl, chosen: fromUrl };
}

/**
 * After Back or Forward, what the browser's address names, whatever the router's copy
 * still says. `fromUrl` stays that copy, so a change of it is seen when it comes.
 */
export function asAddressed<Choice>(
  held: HeldChoice<Choice>,
  addressed: Choice,
): HeldChoice<Choice> {
  return held.chosen === addressed ? held : { ...held, chosen: addressed };
}

type ChoiceHistory = Pick<History, "pushState">;

/**
 * Shows the choice at once and adds it to the address as a new entry, as the
 * link it stands in for did, so Back returns to the one before. Choosing what's
 * shown does nothing.
 */
export function choose<Choice>(
  held: HeldChoice<Choice>,
  next: Choice,
  setHeld: (held: HeldChoice<Choice>) => void,
  hrefOf: (choice: Choice) => string,
  history: ChoiceHistory,
): void {
  if (next === held.chosen) return;
  setHeld({ fromUrl: held.fromUrl, chosen: next });
  history.pushState(null, "", hrefOf(next));
}

type Click = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
  preventDefault(): void;
};

/**
 * A plain click on a link to a choice shows it in place. A click with a modifier
 * key, or with another button, is left to the browser, so the link still opens
 * in a new tab or window.
 */
export function chooseOnClick(event: Click, pick: () => void): boolean {
  const plain =
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    !event.defaultPrevented;
  if (!plain) return false;
  event.preventDefault();
  pick();
  return true;
}

/**
 * The address of the page that's open, with what `href` has behind its path. The browser's
 * own history takes an address as it is, and only the router knows when the app sits in a
 * folder of its site, as the demo does.
 */
export function onThisPage(href: string, pathname: string): string {
  const query = href.indexOf("?");
  return query === -1 ? pathname : pathname + href.slice(query);
}
