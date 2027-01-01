import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSession } from "@/features/auth/requireSession";
import { currentCountries } from "@/features/settings/currentCountries";
import { ROW_SERVER_ACTIONS } from "@/features/transactions/rowServerActions";
import { loadTrip } from "@/features/trips/loadTrips";
import { TripScreen } from "@/features/trips/TripScreen";

type PageProps = { params: Promise<{ id: string }> };

// Never the trip's own name: a title built from what's stored can end up in a report.
export const metadata: Metadata = { title: "Trip" };

export default async function TripPage({ params }: PageProps) {
  await requireSession();

  const { id } = await params;
  // The countries setting is read alongside the trip, not before it.
  const trip = await loadTrip(id, currentCountries());
  if (trip === "missing") notFound();

  // Keyed by trip, so nothing typed for one is left on the page of another.
  return <TripScreen key={id} trip={trip} rowActions={ROW_SERVER_ACTIONS} />;
}
