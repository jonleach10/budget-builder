import { requireSession, serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import { loadRowTrips } from "@/features/trips/loadRowTrips";

const NEVER_KEPT = { "cache-control": "no-store" };

/** The trips for Edit Row, as an address for the reason the Split form's bills are one. */
export async function GET(request: Request): Promise<Response> {
  await requireSession();

  const id = new URL(request.url).searchParams.get("row") ?? "";
  const trips = await loadRowTrips(await serverClient(), id, reportFrom("/transactions"));
  if (trips === "missing") return Response.json(null, { status: 404, headers: NEVER_KEPT });
  return Response.json(trips, { status: trips === null ? 500 : 200, headers: NEVER_KEPT });
}
