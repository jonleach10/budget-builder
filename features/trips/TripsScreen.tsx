"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plane } from "lucide-react";
import { IntentLink } from "@/components/intent-link";
import { PageFrame } from "@/components/page-frame";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { EmptyPanel, InfoNotice, RemainingAmount } from "@/features/budget/ScreenParts";
import { nameKey } from "@/features/settings/names";
import { createTripAction } from "./actions";
import { TripNameDialog } from "./TripDialogs";
import type { TripsList } from "./tripsList";
import { tripHref, TRIPS_PATH } from "./tripsPaths";

const TITLE = "Trips";

type Trip = TripsList["trips"][number];

function None() {
  return <span className="text-muted-foreground">-</span>;
}

function TripLink({ id, name }: Trip) {
  return (
    <IntentLink
      href={tripHref(id)}
      className="inline-flex min-h-11 items-center rounded-sm text-foreground underline underline-offset-2 outline-none [overflow-wrap:anywhere] hover:text-white focus-visible:ring-2 focus-visible:ring-ring md:min-h-0">
      {name}
    </IntentLink>
  );
}

function TripsTable({ trips }: { trips: readonly Trip[] }) {
  return (
    <section
      aria-label="Trips"
      className="hidden overflow-hidden rounded-2xl bg-card shadow-glass md:block">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] table-fixed text-body-sm">
          <caption className="sr-only">Trips, the one with the newest row first</caption>
          <thead className="bg-background text-caption text-muted-foreground">
            <tr className="border-b border-border">
              <th scope="col" className="py-2.5 pr-2 pl-6 text-left font-medium">
                Trip
              </th>
              <th scope="col" className="w-44 px-2 py-2.5 text-left font-medium">
                Months
              </th>
              <th scope="col" className="w-24 px-2 py-2.5 text-right font-medium">
                Rows
              </th>
              <th scope="col" className="w-28 px-2 py-2.5 text-right font-medium">
                Planned
              </th>
              <th scope="col" className="w-28 px-2 py-2.5 text-right font-medium">
                Spent
              </th>
              <th scope="col" className="w-32 py-2.5 pr-6 pl-2 text-right font-medium">
                Left
              </th>
            </tr>
          </thead>
          <tbody>
            {trips.map((trip) => (
              <tr
                key={trip.id}
                className="border-b border-border align-top tabular-nums last:border-b-0">
                <th scope="row" className="py-2.5 pr-2 pl-6 text-left font-normal">
                  <TripLink {...trip} />
                </th>
                <td className="px-2 py-2.5">
                  {trip.months ?? <None />}
                  {trip.newest !== null && (
                    <div className="text-caption text-muted-foreground">
                      {`Newest row ${trip.newest}`}
                    </div>
                  )}
                </td>
                <td className="px-2 py-2.5 text-right">{trip.rows}</td>
                <td className="px-2 py-2.5 text-right">{trip.planned ?? <None />}</td>
                <td className="px-2 py-2.5 text-right">{trip.spent}</td>
                <td className="py-2.5 pr-6 pl-2 text-right">
                  {trip.left === null ? <None /> : <RemainingAmount {...trip.left} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TripCards({ trips }: { trips: readonly Trip[] }) {
  return (
    <section
      aria-label="Trips"
      className="overflow-hidden rounded-2xl bg-card shadow-glass md:hidden">
      <ul className="divide-y divide-border text-body-sm tabular-nums">
        {trips.map((trip) => (
          <li key={trip.id} className="flex flex-col gap-1 px-4 py-2">
            <div className="flex items-center justify-between gap-3">
              <TripLink {...trip} />
              <span className="shrink-0">{trip.spent}</span>
            </div>
            <div className="flex justify-between gap-3 text-caption text-muted-foreground">
              <span>
                {trip.months === null ? trip.rows : `${trip.months} · ${trip.rows}`}
                {trip.newest !== null && ` · Newest ${trip.newest}`}
              </span>
              {trip.planned !== null && trip.left !== null && (
                <span className="shrink-0 text-right">
                  <span className="block">{`${trip.planned} planned`}</span>
                  <RemainingAmount {...trip.left} suffix=" left" />
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EmptyTrips({ onNew }: { onNew: () => void }) {
  return (
    <EmptyPanel
      title="No Trips Yet"
      text="Create one to add up spending across months."
      icon={
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-frost-wash text-foreground shadow-hairline">
          <Plane className="size-6" strokeWidth={1.5} aria-hidden="true" />
        </span>
      }>
      <Button type="button" className="h-11 md:h-9" onClick={onNew}>
        New Trip
      </Button>
    </EmptyPanel>
  );
}

/**
 * Creates a trip under an ID made here. A name sent again after its reply was lost goes
 * with the same ID, so the server gives the trip it made and doesn't call the name taken.
 * Other names can be tried in between.
 */
function useCreateTrip() {
  const ids = useRef(new Map<string, string>());
  return {
    create(name: string) {
      const key = nameKey(name);
      const id = ids.current.get(key) ?? crypto.randomUUID();
      ids.current.set(key, id);
      return createTripAction(id, name);
    },
    /** Once one is made and answered, every name is for a new trip again. */
    done() {
      ids.current.clear();
    },
  };
}

function ReadyTrips({ list: { subtitle, notice, trips } }: { list: TripsList }) {
  const router = useRouter();
  const newTrip = useCreateTrip();
  const [isNaming, setIsNaming] = useState(false);
  const openNew = () => setIsNaming(true);

  /** An owner who went Back before the reply stays where they are. */
  function openTrip(id?: string) {
    newTrip.done();
    setIsNaming(false);
    if (id !== undefined && window.location.pathname === TRIPS_PATH) router.push(tripHref(id));
  }

  return (
    <PageFrame
      title={TITLE}
      subtitle={subtitle}
      action={
        trips.length > 0 && (
          <Button type="button" className="h-11 max-md:w-full md:h-9" onClick={openNew}>
            New Trip
          </Button>
        )
      }>
      {notice !== null && <InfoNotice text={notice} />}
      {trips.length === 0 ? (
        <EmptyTrips onNew={openNew} />
      ) : (
        <>
          <TripsTable trips={trips} />
          <TripCards trips={trips} />
        </>
      )}
      {isNaming && (
        <TripNameDialog
          title="New Trip"
          name=""
          hint="Add trip categories and planned amounts after you create it."
          submitText="Create Trip"
          onClose={() => setIsNaming(false)}
          send={newTrip.create}
          onSaved={openTrip}
        />
      )}
    </PageFrame>
  );
}

export function TripsScreen({ list }: { list: TripsList | null }) {
  if (list !== null) return <ReadyTrips list={list} />;
  return (
    <PageFrame title={TITLE} subtitle="">
      <Notice
        message={{
          tone: "error",
          text: "Your trips can't be loaded. Reload the page to try again.",
        }}
      />
    </PageFrame>
  );
}
