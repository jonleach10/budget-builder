"use server";

import { revalidatePath } from "next/cache";
import { requireSession, serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import type { ActionResult } from "@/lib/actionResult";
import { isCountries, saveCountries } from "./countries";

/** Setup saves here too, and its reports name Settings, because an action isn't told its page. */
const report = reportFrom("/settings");

/** Saves the owner's countries, from the setup page or from Settings. */
export async function chooseCountriesAction(
  choice: string,
): Promise<ActionResult> {
  await requireSession();
  if (!isCountries(choice)) {
    return { ok: false, message: "Choose US Only or US and Germany." };
  }
  const result = await saveCountries(await serverClient(), choice, report);
  if (result === "failed") {
    return { ok: false, message: "Your choice wasn't saved. Try again." };
  }
  // Every screen hides or shows Germany by this setting.
  revalidatePath("/", "layout");
  return { ok: true };
}
