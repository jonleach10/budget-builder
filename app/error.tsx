"use client";

import { Button } from "@/components/ui/button";
import { AuthCard } from "@/features/auth/AuthCard";
import { type ErrorPageProps, useCrashReport } from "@/features/monitoring/errorPage";
import { useTabTitle } from "@/hooks/use-tab-title";

/**
 * For a crash outside the screens: in the signed-in layout, which the error page
 * beside it can't catch, or on a log-in or setup page.
 */
export default function AppError({ error, retry }: ErrorPageProps) {
  useCrashReport(error);
  useTabTitle("Something Went Wrong · Budget Builder");

  return (
    <div role="alert" className="flex min-h-screen items-center justify-center px-4 py-8">
      <AuthCard
        title="Something Went Wrong"
        description="Budget Builder hit an error and can't open. Try again, or come back in a few minutes.">
        <Button className="w-full" onClick={() => retry()}>
          Try Again
        </Button>
      </AuthCard>
    </div>
  );
}
