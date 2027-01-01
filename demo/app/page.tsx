import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoOverview } from "@/features/demo/DemoOverview";

export const metadata: Metadata = { title: "Overview" };

/** The address is read in the browser, so the built page waits for it there. */
export default function OverviewPage() {
  return (
    <Suspense>
      <DemoOverview />
    </Suspense>
  );
}
