import { serverClient } from "@/features/auth/requireSession";
import { reportFrom } from "@/features/monitoring/report";
import type { DataSource } from "@/lib/dataSource";
import { readReviewInbox, type CountriesRead } from "./readInbox";
import type { ReviewInbox } from "./reviewInbox";

const REVIEW: DataSource = { connect: serverClient, report: reportFrom("/review") };

/** The Review Inbox for its page, read as the logged-in user. */
export function loadReviewInbox(
  thisMonth: string,
  countries: CountriesRead,
): Promise<ReviewInbox | null> {
  return readReviewInbox(REVIEW, thisMonth, countries);
}
