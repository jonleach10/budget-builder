"use client";

import { Button } from "@/components/ui/button";

/** Opens the same address again, which still names the page that was asked for. */
export function TryAgainButton() {
  return (
    <Button className="w-full" onClick={() => window.location.reload()}>
      Try Again
    </Button>
  );
}
