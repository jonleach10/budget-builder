"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Card } from "@/components/ui/card";
import type { NoticeMessage } from "@/components/ui/notice";
import { downloadBackup } from "./downloadBackup";

/** What the owner can do with everything stored: for now, back it up. */
export function DataSection({
  show,
}: {
  /** Shows the result in the screen's own notice, or clears it. */
  show: (message: NoticeMessage | null) => void;
}) {
  const [backingUp, setBackingUp] = useState(false);

  async function handleBackUp() {
    setBackingUp(true);
    show(null);
    show(await downloadBackup());
    setBackingUp(false);
  }

  return (
    <section aria-label="Data" className="flex flex-col gap-3 md:gap-4">
      <h2 className="text-body font-medium text-ice-highlight">Data</h2>
      <Card className="flex flex-col gap-4 p-4 md:flex-row md:items-start md:justify-between md:gap-6 md:p-6">
        <div className="min-w-0 space-y-0.5 md:max-w-[560px]">
          <h3 className="text-body font-medium text-ice-highlight">Backup</h3>
          <p className="text-body-sm text-muted-foreground">
            Downloads one .zip file with a CSV for every table and a data.json
            copy for restoring. It holds your real bank text, so keep it in a
            folder that isn&apos;t synced.
          </p>
        </div>
        <OutlineButton className="shrink-0" disabled={backingUp} onClick={handleBackUp}>
          {!backingUp && <Download strokeWidth={1.5} aria-hidden="true" />}
          {backingUp ? "Backing Up..." : "Back Up"}
        </OutlineButton>
      </Card>
    </section>
  );
}
