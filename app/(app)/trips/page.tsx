import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import { currentCountries } from "@/features/settings/currentCountries";
import { loadTripsList } from "@/features/trips/loadTrips";
import { TripsScreen } from "@/features/trips/TripsScreen";

export const metadata: Metadata = { title: "Trips" };

export default async function TripsPage() {
  await requireSession();

  // The countries setting is read alongside the trips, not before them.
  return <TripsScreen list={await loadTripsList(currentCountries())} />;
}
