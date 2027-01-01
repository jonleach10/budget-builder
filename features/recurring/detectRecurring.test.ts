import { describe, expect, it } from "vitest";
import { addDays } from "@/features/fx/dates";
import { MoneyError } from "@/lib/money";
import {
  detectRecurring,
  READ_DAYS,
  type RecurringRow,
  type RecurringSeries,
} from "./detectRecurring";

/** Every name, amount and ID here is made up. */

let made = 0;

/** A Spending charge on the card, `minor` as a positive amount. */
function charge(postedOn: string, minor = 1199, extra: Partial<RecurringRow> = {}): RecurringRow {
  made += 1;
  return {
    id: `row-${String(made).padStart(5, "0")}`,
    account_id: "acct-card",
    posted_on: postedOn,
    amount_minor: -minor,
    currency: "USD",
    description: "SAMPLE STREAM",
    note: null,
    base_amount_minor: -minor,
    base_currency: "USD",
    type: "spending",
    category_id: "cat-leisure",
    hidden: false,
    ppd_id: null,
    ordering_party_id: null,
    possible_duplicate: false,
    ...extra,
  };
}

/** One charge on the 16th of each month, the last in November 2026. */
function monthly(amounts: readonly number[], extra: Partial<RecurringRow> = {}): RecurringRow[] {
  return amounts.map((minor, index) => {
    const month = new Date(Date.UTC(2026, 10 - (amounts.length - 1 - index), 16));
    return charge(month.toISOString().slice(0, 10), minor, extra);
  });
}

/** Charges with these many days between them. */
function apart(...gaps: number[]): RecurringRow[] {
  let day = "2024-03-05";
  return [charge(day), ...gaps.map((gap) => charge((day = addDays(day, gap))))];
}

const TODAY = "2026-11-20";

const detect = (rows: readonly RecurringRow[], today = TODAY) => detectRecurring(rows, today);

function only(rows: readonly RecurringRow[], today = TODAY): RecurringSeries {
  const found = detect(rows, today);
  expect(found).toHaveLength(1);
  return found[0];
}

const usd = (minor: number) => ({ minor, currency: "USD" });

describe("a cadence", () => {
  it("is monthly from the third charge, at a fixed price", () => {
    expect(only(apart(30, 30))).toMatchObject({ cadence: "monthly", varies: false, yearly: usd(14_388) });
    expect(detect(apart(30))).toEqual([]);
  });

  it("is yearly from the second charge", () => {
    expect(only(apart(365))).toMatchObject({ cadence: "yearly", varies: false, yearly: usd(1199) });
    expect(detect([charge("2026-11-16")])).toEqual([]);
  });

  it.each([
    [[25, 25], "monthly"],
    [[35, 35], "monthly"],
    [[24, 24], undefined],
    [[36, 36], undefined],
    [[350], "yearly"],
    [[380], "yearly"],
    [[349], undefined],
    [[381], undefined],
    [[14, 14, 14], undefined],
  ])("with %j days between charges is %s", (gaps, cadence) => {
    expect(detect(apart(...gaps))[0]?.cadence).toBe(cadence);
  });

  it("isn't found for a shop with other visits beside its monthly one", () => {
    const visits = ["2026-09-03", "2026-09-19", "2026-10-03", "2026-10-11", "2026-11-03", "2026-11-14"];

    expect(detect(visits.map((day, index) => charge(day, index % 2 === 0 ? 5875 : 2310)))).toEqual([]);
  });

  it("goes by the charges since the last long break", () => {
    const old = ["2025-01-16", "2025-02-16", "2025-03-16"].map((day) => charge(day, 5000));

    expect(only([...old, ...monthly([1199, 1199, 1199])])).toMatchObject({
      varies: false,
      yearly: usd(14_388),
    });
    // Two charges since the break are too few, whatever came before.
    expect(detect([...old, ...monthly([1199, 1199])])).toEqual([]);
  });

  it.each([
    ["one missed payment after three in a row", [30, 30, 61], 4],
    ["the shortest gap that leaves", [30, 30, 50], 4],
    ["the longest gap that leaves", [30, 30, 70], 4],
    ["another one, after three more in a row", [30, 30, 61, 30, 30, 61], 7],
    ["a payment 36 days after the last", [30, 30, 36], 4],
    ["a payment 49 days after the last", [30, 30, 49], 4],
    ["one 36 days after, and the next on its usual day", [30, 30, 36, 24], 5],
    ["one 49 days after, and the next on its usual day", [30, 30, 49, 11], 5],
    ["one 50 days after, and the next on its usual day", [30, 30, 50, 10], 5],
    ["one the day before the next", [30, 30, 59, 1], 5],
    // The last usual one and the next are three months apart, or a little less.
    ["a missed payment and then a late one, and the next on its usual day", [30, 30, 66, 24], 5],
    ["the longest gap, and the next on its usual day", [30, 30, 70, 20, 30], 6],
    ["the shortest time from the last usual one to the next", [30, 30, 36, 14], 5],
    ["a late payment that moved the usual day", [30, 30, 45, 30, 30], 6],
    ["a late payment, for as long as the next ones come", [30, 30, 45, 15, 30, 30, 30], 8],
    ["another late one, after three more in a row", [30, 30, 45, 15, 30, 30, 45, 15], 9],
  ])("carries on over %s", (_name, gaps, charges) => {
    const rows = apart(...gaps);
    // Every price differs, so the yearly cost shows which charges are in it.
    const prices = rows.map((row, index) => ({ ...row, amount_minor: -(1000 + index * 100) }));
    const mean = 1000 + ((charges - 1) * 100) / 2;

    expect(only(prices)).toMatchObject({ cadence: "monthly", varies: true, yearly: usd(12 * mean) });
  });

  it.each([
    ["after two charges", [30, 61]],
    ["again after two more", [30, 30, 61, 30, 61]],
    ["for a charge that comes every two months", [61, 61, 61]],
    ["of two payments", [30, 30, 91]],
    ["longer than one missed payment leaves", [30, 30, 71]],
    ["longer than that, with the next soon after", [30, 30, 71, 10]],
    // With fewer than three in a row before it, it isn't known to be monthly yet.
    ["of a late payment after two charges", [30, 45]],
    ["of a late payment after two charges, and the next on its usual day", [30, 45, 15]],
    ["of a second late payment soon after the first", [30, 30, 45, 15, 45]],
    ["of a payment that came early", [30, 30, 15]],
    ["of a late payment and two more in the next month", [30, 30, 45, 15, 12]],
    ["of a late payment, when the next comes before two months are over", [30, 30, 36, 13]],
    ["of a second charge in the month, after one that wasn't late", [30, 30, 35, 15]],
    ["of a late payment and then a long break", [30, 30, 45, 200]],
  ])("ends at a break %s", (_name, gaps) => {
    expect(detect(apart(...gaps))).toEqual([]);
  });

  it("doesn't carry a yearly charge over a missed year", () => {
    expect(detect(apart(365, 730))).toEqual([]);
  });

  it("doesn't depend on the order the rows were read in", () => {
    expect(only(monthly([1199, 1199, 1399]).reverse()).latest.amount).toEqual(usd(1399));
  });
});

describe("what counts as a charge", () => {
  it.each([
    ["hidden", { hidden: true }],
    ["a possible duplicate", { possible_duplicate: true }],
    ["money in", { amount_minor: 1199 }],
    ["a transfer", { type: "transfer" }],
    ["saved", { type: "saved" }],
    ["income", { type: "income" }],
    ["a reimbursement", { type: "reimbursement" }],
    ["one with no merchant key", { description: "[REDACTED]" }],
  ])("isn't a row that's %s", (_name, extra: Partial<RecurringRow>) => {
    expect(detect(monthly([1199, 1199, 1199], extra))).toEqual([]);
  });

  it.each([["spending"], ["personal"], ["split"], [null]])(
    "is a row of type %s, at its whole bank amount",
    (type) => {
      expect(only(monthly([1199, 1199, 1199], { type, category_id: null }))).toMatchObject({
        latest: { type, amount: usd(1199) },
        // A row with no type waits to be decided, so it's listed and not counted.
        counted: type !== null,
      });
    },
  );

  it("isn't a refund, which neither makes a series nor ends one", () => {
    const refund = charge("2026-10-26", 0, { amount_minor: 1199, base_amount_minor: 1199 });

    expect(only([...monthly([1199, 1199, 1199]), refund]).cadence).toBe("monthly");
  });

  it("is one charge when a twin has the same date and amount, dismissed as a duplicate or not", () => {
    const rows = monthly([1199, 1199, 1199]);
    const twins = rows.map(({ posted_on }) => charge(posted_on));

    expect(only([...rows, ...twins])).toMatchObject({ cadence: "monthly", yearly: usd(14_388) });
    // Two amounts on one day are two charges, and two in a cycle aren't monthly.
    expect(detect([...rows, charge("2026-11-16", 1299)])).toEqual([]);
  });
});

describe("a merchant", () => {
  it("has a series for each account it charges", () => {
    const rows = [
      ...monthly([1199, 1199, 1199]),
      ...monthly([899, 899, 899], { account_id: "acct-checking" }),
    ];

    expect(detect(rows).map(({ accountId, yearly }) => [accountId, yearly])).toEqual([
      ["acct-card", usd(14_388)],
      ["acct-checking", usd(10_788)],
    ]);
  });

  const named = (names: readonly string[], extra: Partial<RecurringRow> = {}) =>
    monthly([1199, 1199, 1199], extra).map((row, index) => ({ ...row, description: names[index] }));

  it.each([
    ["the same PPD ID", named(["SAMPLE POWER 01", "SAMPLE POWER 02", "SAMPLE POWER 03"], { ppd_id: "0000000001" })],
    [
      "the same Ordering Party ID",
      named(["Muster Strom A", "Muster Strom B", "Muster Strom C"], { ordering_party_id: "DE00ZZZ00001234567" }),
    ],
    ["text that differs only in case", named(["SAMPLE STREAM", "Sample Stream", "sample stream"])],
    ["the same text around a redacted number", named(["Muster [REDACTED]", "Muster [REDACTED]", "Muster [REDACTED]"])],
  ])("is known by %s", (_name, rows) => {
    expect(detect(rows)).toHaveLength(1);
  });

  it("isn't matched any looser than its key", () => {
    expect(detect(named(["SAMPLE STREAM", "SAMPLE  STREAM", "SAMPLE STREAM"]))).toEqual([]);
    expect(detect(named(["SAMPLE MKTPL*Q097L", "SAMPLE MKTPL*Q107L", "SAMPLE MKTPL*Q117L"]))).toEqual([]);
  });

  it("is named by its latest charge: the label, else the bank text", () => {
    const rows = monthly([1199, 1199, 1199]);
    const labeled = rows.map((row, index) => ({ ...row, note: ["Old name", null, "Streaming"][index] }));

    expect(only(rows).latest).toMatchObject({ title: "SAMPLE STREAM", bankText: null });
    expect(only(labeled).latest).toMatchObject({ title: "Streaming", bankText: "SAMPLE STREAM" });
  });
});

describe("the price", () => {
  it.each([
    [10_200, false],
    [10_201, true],
    [9_800, false],
    [9_799, true],
  ])("after 10000 has changed at %i: %s", (latest, changed) => {
    const { priceChange } = only(monthly([10_000, 10_000, latest]));

    expect(priceChange).toEqual(changed ? { from: usd(10_000), to: usd(latest) } : null);
  });

  it("is flagged when it changes, and the yearly cost goes by the new one", () => {
    expect(only(monthly([1199, 1199, 1399]))).toMatchObject({
      varies: false,
      priceChange: { from: usd(1199), to: usd(1399) },
      needsLook: true,
      yearly: usd(16_788),
    });
  });

  it.each([
    ["the next charge", [1199, 1199, 1399, 1399]],
    ["a first charge at another price", [100, 1399, 1399]],
  ])("is settled again after %s", (_name, amounts) => {
    expect(only(monthly(amounts))).toMatchObject({
      varies: false,
      priceChange: null,
      needsLook: false,
      yearly: usd(16_788),
    });
  });

  it("varies when it moved more than once lately, with no price change to flag", () => {
    expect(only(monthly([1199, 1250, 1399]))).toMatchObject({ varies: true, priceChange: null, needsLook: false });
    expect(only(monthly([8412, 9730, 7655, 10_120]))).toMatchObject({ varies: true, yearly: usd(107_751) });
  });

  it.each([
    ["on the sixth charge back, which is one move too many", [1000, 1000, 1300, 1300, 1300, 1300, 1500], true],
    ["before the last six, which is over", [1000, 1000, 1300, 1300, 1300, 1300, 1300, 1500], false],
  ])("that moved today and %s", (_name, amounts, varies) => {
    expect(only(monthly(amounts))).toMatchObject({ varies, needsLook: !varies });
  });

  it("flags a rise after a trial month, which isn't a move of its own", () => {
    expect(only(monthly([100, 1399, 1399, 1599]))).toMatchObject({
      varies: false,
      priceChange: { from: usd(1399), to: usd(1599) },
      yearly: usd(19_188),
    });
  });

  it("of a yearly charge is news for a month, and keeps its words after", () => {
    const rows = [charge("2025-08-14", 9900), charge("2026-08-14", 10_900)];
    const change = { from: usd(9900), to: usd(10_900) };

    expect(only(rows, "2026-09-13")).toMatchObject({ yearly: usd(10_900), priceChange: change, needsLook: true });
    expect(only(rows, "2026-09-14")).toMatchObject({ varies: false, priceChange: change, needsLook: false });
  });
});

describe("the yearly cost", () => {
  it.each([
    // 67,212 over 5 is 13,442.4.
    [[1000, 1300, 1000, 1300, 1001], 13_442],
    // 110,412 over 8 is 13,801.5.
    [[1000, 1300, 1000, 1300, 1000, 1300, 1000, 1301], 13_802],
    // Only the last 12 count.
    [[99_999, 50_000, ...Array.from({ length: 6 }, () => [1000, 1300]).flat()], 13_800],
  ])("of %j is twelve times the mean, rounded half up to %i", (amounts, yearly) => {
    expect(only(monthly(amounts))).toMatchObject({ varies: true, yearly: usd(yearly) });
  });

  it("has a USD figure from the amounts locked on the charges", () => {
    const euros = (amounts: readonly number[], bases: readonly number[]) =>
      monthly(amounts, { account_id: "acct-giro", currency: "EUR" }).map((row, index) => ({
        ...row,
        base_amount_minor: -bases[index],
      }));

    expect(only(euros([4250, 4250, 4250], [4590, 4632, 4675]))).toMatchObject({
      yearly: { minor: 51_000, currency: "EUR" },
      yearlyBase: usd(56_100),
    });
    expect(only(euros([9150, 8000, 8500], [9900, 8640, 9200]))).toMatchObject({
      yearly: { minor: 102_600, currency: "EUR" },
      yearlyBase: usd(110_960),
    });
  });

  it("throws rather than give a figure too large to hold", () => {
    const huge = Number.MAX_SAFE_INTEGER;

    expect(() => detect(monthly([huge, huge, huge]))).toThrow(MoneyError);
  });
});

describe("the next expected date", () => {
  it.each([
    ["the last day of a longer month", ["2026-12-31", "2027-01-31", "2027-02-28"], "2027-03-31"],
    ["the same month's, after a charge that slipped over its start", ["2026-12-30", "2027-01-30", "2027-03-02"], "2027-03-30"],
    ["the usual day, after one that came a day late", ["2026-11-15", "2026-12-15", "2027-01-16"], "2027-02-15"],
    // 36 and 49 days after 16 December. Both were for 16 January.
    ["the usual day, after a payment 5 days late", ["2026-10-16", "2026-11-16", "2026-12-16", "2027-01-21"], "2027-02-16"],
    ["the usual day, after a payment 18 days late", ["2026-10-16", "2026-11-16", "2026-12-16", "2027-02-03"], "2027-02-16"],
    // From 50 days on it reads as February's, come early, so the date skips a month.
    ["a month further on, after a payment 50 days after the last", ["2026-10-16", "2026-11-16", "2026-12-16", "2027-02-04"], "2027-03-16"],
    // 62 days after, it was for 16 February, and January's was missed.
    ["a month on, after a missed payment", ["2026-10-16", "2026-11-16", "2026-12-16", "2027-02-16"], "2027-03-16"],
    ["the usual day, once a late payment is followed by one on time", ["2026-10-16", "2026-11-16", "2026-12-16", "2027-01-30", "2027-02-16"], "2027-03-16"],
    ["the middle day of the last three", ["2026-08-03", "2026-09-03", "2026-10-05", "2026-11-05"], "2026-12-05"],
    ["the usual day, after one taken on the last day of the month before", ["2026-08-01", "2026-09-01", "2026-10-01", "2026-10-31"], "2026-12-01"],
    [
      "no earlier than the real one, for a charge every 28 days",
      ["2026-10-08", "2026-11-05", "2026-12-03", "2026-12-31", "2027-01-28"],
      "2027-02-28",
    ],
    ["a year on", ["2025-08-14", "2026-08-14"], "2027-08-14"],
    ["28 February, a year after the 29th", ["2027-03-01", "2028-02-29"], "2029-02-28"],
  ])("is %s", (_name, days, next) => {
    expect(only(days.map((day) => charge(day)), days[days.length - 1]).nextExpected).toBe(next);
  });
});

describe("the status", () => {
  /** Any other row on the account, which shows how far its statements reach. */
  const reaching = (day: string, account_id = "acct-card") =>
    charge(day, 0, { account_id, amount_minor: 25_000, type: null, hidden: true });

  // Expected on 16 December, then on 16 January, with five days to come late.
  it.each([
    ["2026-12-21", "2026-12-21", "expected"],
    ["2026-12-21", "2026-12-22", "not-imported"],
    ["2026-12-22", "2026-12-22", "missed"],
    ["2027-01-21", "2027-02-10", "missed"],
    ["2027-01-22", "2027-01-22", "stopped"],
  ])("of a monthly charge, with rows to %s on %s, is %s", (covered, today, status) => {
    expect(only([...monthly([1199, 1199, 1199]), reaching(covered)], today)).toMatchObject({
      status,
      needsLook: status === "missed",
      counted: status !== "stopped",
    });
  });

  // Expected on 14 August 2027, with 15 days to come late, and stopped 60 days after.
  it.each([
    ["2027-08-29", "expected"],
    ["2027-08-30", "missed"],
    ["2027-10-13", "missed"],
    ["2027-10-14", "stopped"],
  ])("of a yearly charge, with rows to %s, is %s", (covered, status) => {
    const rows = [charge("2025-08-14"), charge("2026-08-14"), reaching(covered)];

    expect(only(rows, covered).status).toBe(status);
  });

  it("goes by the charge's own account", () => {
    const rows = [...monthly([1199, 1199, 1199]), reaching("2027-03-01", "acct-checking")];

    expect(only(rows, "2026-12-22").status).toBe("not-imported");
  });

  // The late one was for 16 January. Expected on 16 February, then on 16 March.
  it.each([
    ["2027-02-21", "expected", true],
    ["2027-02-22", "missed", true],
    ["2027-03-21", "missed", true],
    ["2027-03-22", "stopped", false],
  ])("after a late payment that was the last, with rows to %s, is %s", (covered, status, counted) => {
    const late = charge("2027-02-03");

    expect(only([...monthly([1199, 1199]), charge("2026-12-16"), late, reaching(covered)], covered)).toMatchObject({
      status,
      counted,
      yearly: usd(14_388),
    });
  });

  it("stays counted when nothing has been imported on any account for months", () => {
    const rows = [...monthly([1199, 1199, 1199]), reaching("2026-11-18", "acct-checking")];

    expect(only(rows, "2027-04-30")).toMatchObject({
      status: "not-imported",
      outOfDate: false,
      counted: true,
    });
  });

  // It would have stopped on the 21st, had its account's rows gone on.
  it.each([
    ["2027-01-21", false],
    ["2027-01-22", true],
  ])("with another account's rows to %s is out of date: %s", (furthest, outOfDate) => {
    const rows = [...monthly([1199, 1199, 1399]), reaching(furthest, "acct-checking")];

    expect(only(rows, "2027-02-10")).toMatchObject({
      status: "not-imported",
      outOfDate,
      counted: !outOfDate,
      needsLook: !outOfDate,
    });
  });

  it("counts a charge once after its card was replaced", () => {
    const moved = ["2026-04-09", "2026-05-09", "2026-06-09"].map((day) =>
      charge(day, 1549, { account_id: "acct-new-card" }),
    );
    const rows = [...["2026-01-09", "2026-02-09", "2026-03-09"].map((day) => charge(day, 1549)), ...moved];

    expect(detect(rows, "2026-06-20").map(({ accountId, counted }) => [accountId, counted])).toEqual([
      ["acct-card", false],
      ["acct-new-card", true],
    ]);
  });

  it("no longer asks for a look at a new price once the charge has stopped", () => {
    const rows = [...monthly([1199, 1199, 1399]), reaching("2027-01-22")];

    expect(only(rows, "2027-01-22")).toMatchObject({ status: "stopped", needsLook: false });
  });

  it("of a yearly charge can still be missed and stopped in what's read", () => {
    const first = "2024-01-10";
    const second = addDays(first, 380);
    /** The rows read on a day the account's statements reach. */
    const readOn = (today: string) =>
      detect(
        [charge(first), charge(second), reaching(today)].filter(
          ({ posted_on }) => posted_on >= addDays(today, -READ_DAYS),
        ),
        today,
      ).map(({ status }) => status);

    expect(readOn(addDays(second, 365 + 16))).toEqual(["missed"]);
    expect(readOn(addDays(second, 365 + 61))).toEqual(["stopped"]);
    expect(readOn(addDays(first, READ_DAYS))).toEqual(["stopped"]);
    expect(readOn(addDays(first, READ_DAYS + 1))).toEqual([]);
  });
});
