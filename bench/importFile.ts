import { chaseCardFile, type CardRow } from "../features/demo/statements.ts";

/**
 * A large made-up Chase card statement for the import benchmark. Its rows sit
 * years before any seeded month, from 2015 on, so every one is new to a seeded
 * sandbox, and each row's amount is its own, so none is a possible duplicate of
 * another. It's in USD, the base currency, so the import asks no rates service.
 */

/** The sandbox's card account, which the file name's last four digits pick. */
export const IMPORT_FILE_NAME = "Chase2222_Activity_20170101.csv";

const FIRST_DAY = Date.UTC(2015, 0, 1);
const DAY_MS = 86_400_000;

const MERCHANTS = [
  { name: "SAMPLE GROCER #1042", category: "Groceries" },
  { name: "SAMPLE COFFEE 118", category: "Food & Drink" },
  { name: "SAMPLE FUEL 0098", category: "Gas" },
  { name: "SAMPLE PHARMACY", category: "Health & Wellness" },
  { name: "SAMPLE BOOKS", category: "Shopping" },
  { name: "SAMPLE HARDWARE", category: "Home" },
  { name: "SAMPLE BENCH MERCHANT", category: "Shopping" },
] as const;

function isoDay(day: number): string {
  return new Date(FIRST_DAY + day * DAY_MS).toISOString().slice(0, 10);
}

/** `rowsPerDay` rows a day from 1 January 2015, the same file every time. */
export function importRows(count: number, rowsPerDay = 10): CardRow[] {
  return Array.from({ length: count }, (_, index) => {
    const day = Math.floor(index / rowsPerDay);
    const merchant = MERCHANTS[index % MERCHANTS.length];
    return {
      date: isoDay(day),
      postDate: isoDay(day + 1),
      description: merchant.name,
      category: merchant.category,
      type: "Sale",
      // Distinct for every row, so no two rows look the same.
      minor: -(500 + index),
      memo: "",
    };
  });
}

export function importFileText(count: number): string {
  return chaseCardFile(importRows(count));
}
