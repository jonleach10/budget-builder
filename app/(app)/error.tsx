"use client";

import { CircleAlert } from "lucide-react";
import { MessageScreen } from "@/components/message-screen";
import { Button } from "@/components/ui/button";
import { type ErrorPageProps, useCrashReport } from "@/features/monitoring/errorPage";

/** Shown in place of a screen that crashed, with the sidebar still there. */
export default function ScreenError({ error, retry }: ErrorPageProps) {
  useCrashReport(error);

  return (
    <div role="alert">
      <title>Something Went Wrong · Budget Builder</title>
      <MessageScreen
        icon={CircleAlert}
        tone="error"
        title="Something Went Wrong"
        text="This page hit an error and can't be shown. Try again, or open another page.">
        {/* Asks the server again. Next's other choice, reset, only redraws what failed. */}
        <Button className="h-11 md:h-9" onClick={() => retry()}>
          Try Again
        </Button>
      </MessageScreen>
    </div>
  );
}
