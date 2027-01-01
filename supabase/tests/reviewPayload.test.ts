import type { PGlite } from "@electric-sql/pglite";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { REVIEW_ACTIONS } from "@/features/review/__fixtures__/reviewActions";
import { MerchantGroups } from "@/features/review/MerchantGroups";
import { NoMerchantRows } from "@/features/review/NoMerchantRows";
import { PossibleDuplicates } from "@/features/review/PossibleDuplicates";
import { PossibleTransfers } from "@/features/review/PossibleTransfers";
import { readReviewSource } from "@/features/review/loadReviewInbox";
import { buildReviewInbox, type ReviewInbox } from "@/features/review/reviewInbox";
import { ReviewScreen } from "@/features/review/ReviewScreen";
import type { ReviewSection } from "@/features/review/sections";
import { WaitingReimbursements } from "@/features/review/WaitingReimbursements";
import { withRowActions } from "@/features/transactions/__fixtures__/rowEditActions";
import { databaseClient } from "./databaseClient";
import { createTestDatabase } from "./harness";
import { addRandomRows, addReviewAccounts } from "./reviewSeed";

vi.mock("@/features/auth/requireSession", () => ({
  requireSession: vi.fn(),
  serverClient: vi.fn(),
}));
vi.mock("@/hooks/use-server-action", () => ({
  useServerAction: () => ({ pending: false, run: vi.fn() }),
}));

const THIS_MONTH = "2026-11";
/** Lane B's random seed: crowded merchants, amounts and days, about 60% open. */
const SEED = 42;
/** About the owner's real row count, and ten times it. */
const SIZES = [488, 4880] as const;
const SECTIONS: ReviewSection[] = [
  "merchants",
  "no-merchant",
  "transfers",
  "duplicates",
  "reimbursements",
];

const inboxes = new Map<number, ReviewInbox>();

beforeAll(async () => {
  for (const size of SIZES) {
    const db: PGlite = await createTestDatabase();
    await addReviewAccounts(db);
    await addRandomRows(db, SEED, size);
    const source = await readReviewSource(databaseClient(db), THIS_MONTH, "us-and-germany");
    inboxes.set(size, buildReviewInbox(source));
    await db.close();
  }
}, 120_000);

/** The sections the page hands the browser, as the page builds them. */
function pageSlots(inbox: ReviewInbox): Record<ReviewSection, ReactElement> {
  const frame = ReviewScreen({ inbox, section: "merchants", actions: REVIEW_ACTIONS }) as ReactElement<{
    children: ReactElement<{
      children: ReactElement<{ slots: Record<ReviewSection, ReactElement> }>;
    }>;
  }>;
  return frame.props.children.props.children.props.slots;
}

/** The sections as they were built before: every line whole. */
function wholeSlots(inbox: ReviewInbox): Record<ReviewSection, ReactElement> {
  return {
    merchants: createElement(MerchantGroups, {
      groups: inbox.groups,
      categories: inbox.categories,
      actions: REVIEW_ACTIONS.groups,
    }),
    "no-merchant": createElement(NoMerchantRows, {
      rows: inbox.noMerchant,
      categories: inbox.categories,
    }),
    transfers: createElement(PossibleTransfers, {
      matches: inbox.transfers,
      confirmTransfer: REVIEW_ACTIONS.confirmTransfer,
    }),
    duplicates: createElement(PossibleDuplicates, { rows: inbox.duplicates }),
    reimbursements: createElement(WaitingReimbursements, {
      waiting: inbox.waiting,
      categories: inbox.categories,
    }),
  };
}

/** About what the page's payload carries for a section: its props as JSON. */
function bytes(slot: ReactNode): number {
  return JSON.stringify((slot as ReactElement).props).length;
}

function payload(
  slots: Record<ReviewSection, ReactElement>,
): Record<ReviewSection | "all", number> {
  const each = Object.fromEntries(
    SECTIONS.map((section) => [section, bytes(slots[section])]),
  ) as Record<ReviewSection, number>;
  return { ...each, all: SECTIONS.reduce((sum, section) => sum + each[section], 0) };
}

describe.each(SIZES)("Review's page payload, %i random rows", (size) => {
  it("shows every section exactly as before", () => {
    const inbox = inboxes.get(size) as ReviewInbox;
    const page = pageSlots(inbox);
    const whole = wholeSlots(inbox);

    for (const section of SECTIONS) {
      expect(renderToStaticMarkup(withRowActions(page[section])), section).toBe(
        renderToStaticMarkup(withRowActions(whole[section])),
      );
    }
    expect(inbox.transfers.length).toBeGreaterThan(0);
    expect(inbox.duplicates.length).toBeGreaterThan(0);
  });

  it("sends transfers and duplicates with only the fields they show", () => {
    const page = pageSlots(inboxes.get(size) as ReviewInbox);
    const transferLines = (
      page.transfers.props as { matches: { rows: object[] }[] }
    ).matches.flatMap(({ rows }) => rows);
    const duplicateLines = (page.duplicates.props as { rows: object[] }).rows;

    for (const line of [...transferLines, ...duplicateLines]) {
      expect(Object.keys(line).sort()).toEqual([
        "account",
        "amount",
        "bankText",
        "date",
        "id",
        "original",
        "title",
      ]);
    }
  });

  it("sends fewer bytes", () => {
    const inbox = inboxes.get(size) as ReviewInbox;
    const before = payload(wholeSlots(inbox));
    const after = payload(pageSlots(inbox));
    if (process.env.REVIEW_PAYLOAD_LOG) {
      console.info(JSON.stringify({ size, before, after }));
    }

    expect(after.merchants).toBe(before.merchants);
    expect(after["no-merchant"]).toBe(before["no-merchant"]);
    expect(after.transfers).toBeLessThan(before.transfers * 0.6);
    expect(after.duplicates).toBeLessThan(before.duplicates * 0.6);
  });
});
