import { requireSession, serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import { currentCountries } from "@/features/settings/currentCountries";
import { loadShopBills } from "@/features/splits/loadBills";

const NEVER_KEPT = { "cache-control": "no-store" };

/**
 * The same shop's bills, for the Split form. An address and not a server action,
 * because a page sends its actions one at a time, so a slow read would hold up the
 * save.
 */
export async function GET(request: Request): Promise<Response> {
  await requireSession();

  const id = new URL(request.url).searchParams.get("row") ?? "";
  const bills = await loadShopBills(
    await serverClient(),
    id,
    currentCountries(),
    reportFrom("/transactions"),
  );
  if (bills === "missing") return Response.json(null, { status: 404, headers: NEVER_KEPT });
  return Response.json(bills, { status: bills === null ? 500 : 200, headers: NEVER_KEPT });
}
