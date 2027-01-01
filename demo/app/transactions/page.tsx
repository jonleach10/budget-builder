import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoTransactions } from "@/features/demo/DemoTransactions";

export const metadata: Metadata = { title: "Transactions" };

/** The address is read in the browser, so the built page waits for it there. */
export default function TransactionsPage() {
  return (
    <Suspense>
      <DemoTransactions />
    </Suspense>
  );
}
