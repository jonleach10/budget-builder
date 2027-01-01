const STORED_AS = "new-trip-key";

/**
 * What this tab sends with every new trip until one is made and answered. The server
 * works out the trip's ID from it and the name, so a name sent again after its reply
 * was lost finds the trip it made. The tab keeps it across a reload, which the page asks
 * for when a save gets no answer. It's a random ID, so nothing typed stays in the browser.
 */
export function newTripKey(): string {
  const kept = sessionStorage.getItem(STORED_AS);
  if (kept !== null) return kept;
  const key = crypto.randomUUID();
  sessionStorage.setItem(STORED_AS, key);
  return key;
}

/** Once a trip is made and answered, every name is for a new trip again. */
export function forgetNewTripKey(): void {
  sessionStorage.removeItem(STORED_AS);
}
