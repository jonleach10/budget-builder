import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSession } from "@/features/auth/requireSession";

export const metadata: Metadata = { title: "Page Not Found" };

/**
 * Takes an address that isn't a screen, so not-found.tsx shows inside the
 * signed-in layout. Without this route Next shows a page of its own, with no sidebar.
 * One ending like an image, such as /x.png, stays blank: the proxy skips those, so
 * the page gets the policy for files, which blocks its scripts.
 */
export default async function UnknownAddress(): Promise<never> {
  await requireSession();
  notFound();
}
