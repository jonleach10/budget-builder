import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoBudget } from "@/features/demo/DemoBudget";

export const metadata: Metadata = { title: "Budget" };

/** The address is read in the browser, so the built page waits for it there. */
export default function BudgetPage() {
  return (
    <Suspense>
      <DemoBudget />
    </Suspense>
  );
}
