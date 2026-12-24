"use server";

import { revalidatePath } from "next/cache";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import type { Countries } from "@/features/settings/countries";
import { currentCountries } from "@/features/settings/currentCountries";
import { IMPORT_UNFINISHED } from "./importMessages";
import { importStatements, type ImportResult } from "./importStatements";
import { FILES_FIELD } from "./uploadLimit";

const report = reportFrom("/import");

/**
 * Logs nothing, because a failure's text can name a statement file. The date is
 * in UTC, so a row dated today in Germany can wait for the next import, and a
 * later import stores it.
 */
export async function importStatementsAction(
  form: FormData,
): Promise<ImportResult> {
  await requireSession();

  const files = form
    .getAll(FILES_FIELD)
    .filter((value): value is File => value instanceof File);

  const countries = await ownerCountries();
  if (countries === "failed") return { ok: false, message: IMPORT_UNFINISHED };

  const result = await importStatements({
    files,
    client: await serverClient(),
    fetch: globalThis.fetch,
    report,
    today: new Date().toISOString().slice(0, 10),
    countries,
  });

  if (result.ok) revalidatePath("/", "layout");
  return result;
}

/** A failed settings read answers like a failed import, which never throws. */
async function ownerCountries(): Promise<Countries | null | "failed"> {
  try {
    return await currentCountries();
  } catch (error) {
    report(error);
    return "failed";
  }
}
