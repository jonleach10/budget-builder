import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoReview } from "@/features/demo/DemoReview";

export const metadata: Metadata = { title: "Review Inbox" };

/** The address is read in the browser, so the built page waits for it there. */
export default function ReviewPage() {
  return (
    <Suspense>
      <DemoReview />
    </Suspense>
  );
}
