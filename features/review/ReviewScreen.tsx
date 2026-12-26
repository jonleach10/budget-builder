import type { ReactNode } from "react";
import { Check, Upload } from "lucide-react";
import { IntentLink } from "@/components/intent-link";
import { PageFrame } from "@/components/page-frame";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { EmptyPanel } from "@/features/budget/ScreenParts";
import { MerchantGroups } from "./MerchantGroups";
import { NoMerchantRows } from "./NoMerchantRows";
import { PossibleDuplicates } from "./PossibleDuplicates";
import { PossibleTransfers } from "./PossibleTransfers";
import type { InboxEmpty, ReviewInbox } from "./reviewInbox";
import { ReviewSections } from "./ReviewSections";
import type { ReviewSection } from "./sections";
import { shownLine, shownMatch } from "./shownLines";
import { WaitingReimbursements } from "./WaitingReimbursements";

const TITLE = "Review Inbox";

function EmptyInbox({ empty }: { empty: InboxEmpty }) {
  const Icon = empty.kind === "done" ? Check : Upload;
  return (
    <EmptyPanel
      title={empty.title}
      text={empty.text}
      icon={
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-frost-wash text-foreground shadow-hairline">
          <Icon className="size-6" strokeWidth={1.5} aria-hidden="true" />
        </span>
      }>
      {empty.kind === "nothing-imported" && (
        <Button asChild className="h-11 md:h-9">
          <IntentLink href="/import">Go to Import</IntentLink>
        </Button>
      )}
    </EmptyPanel>
  );
}

export function ReviewScreen({
  inbox,
  section,
}: {
  inbox: ReviewInbox | null;
  section: ReviewSection;
}) {
  if (inbox === null) {
    return (
      <PageFrame title={TITLE} subtitle="">
        <Notice
          message={{
            tone: "error",
            text: "The inbox can't be loaded. Reload the page to try again.",
          }}
        />
      </PageFrame>
    );
  }

  if (inbox.empty !== null) {
    return (
      <PageFrame title={TITLE} subtitle={inbox.subtitle}>
        <EmptyInbox empty={inbox.empty} />
      </PageFrame>
    );
  }

  return (
    <PageFrame title={TITLE} subtitle={inbox.subtitle}>
      <ReviewSections
        section={section}
        counts={{
          merchants: inbox.groups.length,
          "no-merchant": inbox.noMerchant.length,
          transfers: inbox.transfers.length,
          duplicates: inbox.duplicates.length,
          reimbursements: inbox.waiting.rows.length,
        }}
        slots={sectionSlots(inbox)}
      />
    </PageFrame>
  );
}

/** Every section, built from the one load, so a tab shows its section with no request. */
function sectionSlots(inbox: ReviewInbox): Record<ReviewSection, ReactNode> {
  return {
    merchants: <MerchantGroups groups={inbox.groups} categories={inbox.categories} />,
    "no-merchant": (
      <NoMerchantRows rows={inbox.noMerchant} categories={inbox.categories} />
    ),
    // Only the fields these two show, so the page carries about half the bytes.
    transfers: <PossibleTransfers matches={inbox.transfers.map(shownMatch)} />,
    duplicates: <PossibleDuplicates rows={inbox.duplicates.map(shownLine)} />,
    reimbursements: (
      <WaitingReimbursements waiting={inbox.waiting} categories={inbox.categories} />
    ),
  };
}
