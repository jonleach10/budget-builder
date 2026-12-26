import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import { TestError } from "@/features/monitoring/testError";

export const metadata: Metadata = { title: "Test Error" };

/** Crashes on purpose, to check the error page and the report on the live app. No screen links to it. */
export default async function TestErrorPage(): Promise<never> {
  await requireSession();
  throw new TestError();
}
