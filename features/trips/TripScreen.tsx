"use client";

import { useState } from "react";
import { Plane } from "lucide-react";
import { IntentLink } from "@/components/intent-link";
import { PageFrame } from "@/components/page-frame";
import { DangerButton, OutlineButton } from "@/components/ui/action-buttons";
import { Button } from "@/components/ui/button";
import { Notice, useNotice } from "@/components/ui/notice";
import { EmptyPanel, InfoNotice } from "@/features/budget/ScreenParts";
import { EditRowDialog } from "@/features/transactions/EditRow";
import {
  RowEditActionsProvider,
  type RowEditActions,
} from "@/features/transactions/rowEditActions";
import type { TransactionLine } from "@/features/transactions/transactionsScreenData";
import { deleteTripAction, renameTripAction } from "./actions";
import type { TripScreenData } from "./loadTrips";
import { TripCategories } from "./TripCategories";
import { DeleteDialog, TripNameDialog } from "./TripDialogs";
import type { TripPage } from "./tripPage";
import { TripPlan, TripSummary } from "./TripPlan";
import { TripRows } from "./TripRows";
import { deleteTripText } from "./tripTexts";
import { PLAN_FORM_ID, usePlannedAmounts, type PlannedAmounts } from "./usePlannedAmounts";

type Open = "rename" | "delete" | null;

function HeaderButtons({
  canPlan,
  planned,
  onOpen,
}: {
  canPlan: boolean;
  planned: PlannedAmounts;
  onOpen: (open: Open) => void;
}) {
  return (
    <div className="flex w-full gap-2 md:w-auto max-md:[&>*]:flex-1">
      {canPlan && (
        <Button
          type="submit"
          form={PLAN_FORM_ID}
          className="hidden h-9 md:inline-flex"
          disabled={planned.saving}>
          {planned.saving ? "Saving..." : "Save Planned Amounts"}
        </Button>
      )}
      <OutlineButton onClick={() => onOpen("rename")}>Rename Trip</OutlineButton>
      <DangerButton onClick={() => onOpen("delete")}>Delete Trip</DangerButton>
    </div>
  );
}

function NoRows({ title, text }: NonNullable<TripPage["empty"]>) {
  return (
    <EmptyPanel
      title={title}
      text={text}
      icon={
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-frost-wash text-foreground shadow-hairline">
          <Plane className="size-6" strokeWidth={1.5} aria-hidden="true" />
        </span>
      }>
      <Button
        asChild
        variant="ghost"
        className="h-11 bg-frost-wash text-white shadow-hairline hover:bg-accent md:h-9">
        <IntentLink href="/transactions">Go to Transactions</IntentLink>
      </Button>
    </EmptyPanel>
  );
}

function TripDialogs({
  page: { id, name, transactions },
  open,
  onClose,
}: {
  page: TripPage;
  open: Open;
  onClose: () => void;
}) {
  if (open === "rename") {
    return (
      <TripNameDialog
        title="Rename Trip"
        name={name}
        submitText="Save"
        onClose={onClose}
        send={(typed) => renameTripAction(id, typed)}
        onSaved={() => onClose()}
      />
    );
  }
  if (open === "delete") {
    return (
      <DeleteDialog
        title="Delete Trip"
        text={deleteTripText(name, transactions)}
        onClose={onClose}
        send={() => deleteTripAction(id, transactions)}
        // The server goes to the list instead, so this only closes a question that's done.
        onDeleted={onClose}
      />
    );
  }
  return null;
}

function ReadyTrip({ trip: { page, lines, categories } }: { trip: TripScreenData }) {
  const { message, show, region } = useNotice();
  const planned = usePlannedAmounts(page, show);
  const [open, setOpen] = useState<Open>(null);
  const [editing, setEditing] = useState<TransactionLine | null>(null);
  const lineNow = (id?: string) => lines.find((line) => line.id === id) ?? null;

  return (
    <PageFrame
      title={page.name}
      subtitle={page.subtitle}
      action={
        <HeaderButtons canPlan={page.ordered.length > 0} planned={planned} onOpen={setOpen} />
      }>
      <Notice message={message} region={region} />
      <div role="status" className="flex flex-col gap-4 empty:absolute">
        {planned.gone.map((text) => (
          <InfoNotice key={text} text={text} />
        ))}
      </div>
      {page.notices.map((text) => (
        <InfoNotice key={text} text={text} />
      ))}
      {(page.empty === null || page.categories.length > 0) && (
        <TripSummary summary={page.summary} />
      )}
      <TripPlan page={page} planned={planned} />
      {page.empty === null ? (
        <TripRows months={page.months} total={page.summary.spent} onEdit={(id) => setEditing(lineNow(id))} />
      ) : (
        <NoRows {...page.empty} />
      )}
      <TripCategories page={page} show={show} />

      <TripDialogs page={page} open={open} onClose={() => setOpen(null)} />
      <EditRowDialog
        // Looked up each time, so a save that partly lands shows what's now stored. A row
        // that left the trip meanwhile stays open, or the reason a save was refused goes too.
        line={lineNow(editing?.id) ?? editing}
        hasLeft={editing !== null && lineNow(editing.id) === null}
        categories={categories}
        onClose={() => setEditing(null)}
        onSaved={() => show(null)}
        onSplit={(text) => show({ tone: "done", text })}
      />
    </PageFrame>
  );
}

export function TripScreen({
  trip,
  rowActions,
}: {
  trip: TripScreenData | null;
  /** What the trip's rows and their dialogs ask for. */
  rowActions: RowEditActions;
}) {
  if (trip !== null) {
    return (
      <RowEditActionsProvider actions={rowActions}>
        <ReadyTrip trip={trip} />
      </RowEditActionsProvider>
    );
  }
  return (
    <PageFrame title="Trip" subtitle="">
      <Notice
        message={{
          tone: "error",
          text: "This trip can't be loaded. Reload the page to try again.",
        }}
      />
    </PageFrame>
  );
}
