import type { AddRowsResult, LeftRows } from "./bulkTrip";
import { rowsText } from "./tripTexts";

/** What adding several rows to a trip says, before a save and after it. */

export function selectedText(rows: number): string {
  return `${rowsText(rows)} selected`;
}

export function addRowsTitle(rows: number): string {
  return `Add ${rows.toLocaleString("en-US")} ${rows === 1 ? "Row" : "Rows"} to a Trip`;
}

const rowsAre = (rows: number) => `${rowsText(rows)} ${rows === 1 ? "is" : "are"}`;

export function movesText(rows: number, trip: string): string | null {
  if (rows === 0) return null;
  return `${rowsAre(rows)} in another trip. Adding moves ${rows === 1 ? "it" : "them"} to ${trip}.`;
}

export function staysText(rows: number, trip: string): string | null {
  if (rows === 0) return null;
  const stays = rows === 1 ? "it stays as it is" : "they stay as they are";
  return `${rowsAre(rows)} already in ${trip}, so ${stays}.`;
}

export function newCategoryText(rows: number, trip: string, category: string): string | null {
  if (rows === 0) return null;
  const whose = rows === 1 ? "its" : "their";
  return `${rowsAre(rows)} already in ${trip}. Adding changes ${whose} trip category to ${category}.`;
}

export function cantAddText(rows: number): string | null {
  if (rows === 0) return null;
  const [have, them] = rows === 1 ? ["it has", "it"] : ["they have", "them"];
  return `${rowsText(rows)} can't be added, because ${have} changed since this page loaded. Reload the page to see ${them}.`;
}

export function notCountedText(rows: number): string | null {
  if (rows === 0) return null;
  return `${rowsText(rows)} won't be in the trip's total. Only Spending rows that have a category and aren't hidden count.`;
}

function leftText(rows: number, one: string, several: string): string | null {
  if (rows === 0) return null;
  return `${rowsText(rows)} ${rows === 1 ? "wasn't" : "weren't"} added, because ${rows === 1 ? one : several}.`;
}

/** Why rows weren't added, one sentence for each reason. */
export function leftTexts({ moved, split, missing }: LeftRows): string[] {
  return [
    leftText(
      moved,
      "its trip has changed since you selected it",
      "their trips have changed since you selected them",
    ),
    leftText(
      split,
      "it's split and each part has its own trip",
      "they're split and each part has its own trip",
    ),
    leftText(missing, "it no longer exists", "they no longer exist"),
  ].flatMap((text) => text ?? []);
}

/**
 * What the page says after a save that put at least one row in the trip, or found it
 * there. `category` is the trip category selected, if one was.
 */
export function addedText(
  { added, changed, already, ...left }: Extract<AddRowsResult, { ok: true }>,
  trip: string,
  category: string | undefined,
): string {
  const have = changed === 1 ? "has" : "have";
  const were = `${rowsText(already)} ${already === 1 ? "was" : "were"} already`;
  return [
    ...(added === 0 ? [] : [`${rowsText(added)} added to ${trip}.`]),
    ...(changed === 0
      ? []
      : [`${rowsText(changed)} in ${trip} now ${have} the trip category ${category}.`]),
    ...(already === 0 ? [] : [added === 0 ? `${were} in ${trip}.` : `${were} there.`]),
    ...leftTexts(left),
  ].join(" ");
}
