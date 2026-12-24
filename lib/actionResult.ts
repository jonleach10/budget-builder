import type { Reporter } from "@/features/monitoring/reporter";
import { DatabaseError, type DatabaseOperation } from "./databaseError";

/** What a server action tells the screen. A message never holds row data. */
export type ActionResult =
  | { ok: true; notice?: string }
  | { ok: false; message: string };

/** The result of one stored write. */
export type WriteResult = "done" | "missing" | "failed";

/**
 * Reads a write that asked for its rows back. Supabase doesn't treat a filter
 * that matched nothing as an error, so an empty list is the only sign of it.
 * A failed write is reported by its name alone, because the error can quote a row.
 */
export function changedRows(
  { data, error }: { data: readonly unknown[] | null; error: unknown },
  operation: DatabaseOperation,
  report: Reporter,
): WriteResult {
  if (error) {
    report(new DatabaseError(operation));
    return "failed";
  }
  return data !== null && data.length > 0 ? "done" : "missing";
}
