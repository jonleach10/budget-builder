"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { readReviewInbox } from "@/features/review/readInbox";
import { ReviewScreen } from "@/features/review/ReviewScreen";
import { readReviewSection } from "@/features/review/sections";
import { paramsOf } from "@/features/transactions/transactionsParams";
import { FormReaderProvider } from "@/hooks/use-form-reader";
import { formReader, reviewActions } from "./demoActions";
import { useDemo, useDemoScreen } from "./DemoShell";

/** The app's Review Inbox, on the sample data. */
export function DemoReview() {
  const demo = useDemo();
  const section = readReviewSection(paramsOf(useSearchParams()));
  const actions = useMemo(() => reviewActions(demo), [demo]);
  const reader = useMemo(() => formReader(demo), [demo]);
  const shown = useDemoScreen(
    async (source, today) => ({ inbox: await readReviewInbox(source, today.slice(0, 7), "us-and-germany") }),
    "inbox",
  );
  if (shown === undefined) return null;

  return (
    <FormReaderProvider value={reader}>
      <ReviewScreen {...shown} section={section} actions={actions} />
    </FormReaderProvider>
  );
}
