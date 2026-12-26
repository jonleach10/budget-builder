import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * True only while React takes over a page the server drew. Its fields work before
 * that, so they can hold text by then, and React would put its own starting value
 * over it. Later the page's old fields can still be there while a new screen is
 * drawn, so nothing else may read them.
 */
export function useTakingOver(): boolean {
  return useSyncExternalStore(never, () => false, () => true);
}

/** What the fields that match hold already. None on the server. */
export function textInFields(selector: string): string[] {
  if (typeof document === "undefined") return [];
  return [...document.querySelectorAll<HTMLInputElement>(selector)].map(({ value }) => value);
}

/** Text typed, or filled in by the browser, before the page's code loaded. */
export function useEarlyText(selector: string): string {
  const takingOver = useTakingOver();
  return takingOver ? (textInFields(selector)[0] ?? "") : "";
}
