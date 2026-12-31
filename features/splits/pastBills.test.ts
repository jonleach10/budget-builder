import { describe, expect, it } from "vitest";
import { addDays } from "@/features/fx/dates";
import { sumMinor } from "@/lib/money";
import {
  choiceForName,
  datesSeen,
  isSamePurchase,
  namesUsed,
  suggestParts,
  type ShopRow,
} from "./pastBills";
import type { SplitPart } from "./splitRows";

/** Made-up bills from one shop. Nothing here is real. */

type PartSample = [name: string | null, minor: number, category: string | null];

const BILL = {
  id: "december",
  postedOn: "2026-12-16",
  amount: { minor: -3796, currency: "USD" },
};

const CLOUD: PartSample = ["Cloud Storage 200 GB", -299, "Utilities & phone"];
const MUSIC: PartSample = ["Musicbox Family", -1699, "Leisure & fitness"];
const NOTES: PartSample = ["Paper Notes", -199, "Shopping"];

type Past = { rows: ShopRow[]; parts: SplitPart[] };

/** A split bill. A part with no category is Personal. */
function splitBill(postedOn: string, samples: readonly PartSample[], change: Partial<ShopRow> = {}): Past {
  const id = change.id ?? `bill-${postedOn}`;
  const currency = change.amount?.currency ?? "USD";
  return {
    rows: [{
      id,
      postedOn,
      amount: { minor: sumMinor(samples.map(([, minor]) => minor)), currency },
      type: "split",
      category: null,
      hidden: false,
      name: null,
      ...change,
    }],
    parts: samples.map(([name, minor, category], position) => ({
      id: `${id}-${position}`,
      transactionId: id,
      position,
      amount: { minor, currency },
      type: category === null ? "personal" : "spending",
      category,
      name,
    })),
  };
}

/** A bill that was never split. */
function wholeBill(postedOn: string, minor: number, change: Partial<ShopRow> = {}): Past {
  return {
    rows: [{
      id: `bill-${postedOn}`,
      postedOn,
      amount: { minor, currency: "USD" },
      type: "spending",
      category: "Education",
      hidden: false,
      name: null,
      ...change,
    }],
    parts: [],
  };
}

function history(...bills: Past[]): Past {
  return {
    rows: bills.flatMap(({ rows }) => rows),
    parts: bills.flatMap(({ parts }) => parts),
  };
}

function names(past: Past) {
  const { filledIn, offered } = suggestParts(BILL, past);
  return {
    filledIn: filledIn.map(({ name }) => name),
    offered: offered.map(({ name }) => name),
  };
}

const NONE = { filledIn: [], offered: [] };

/** The date a number of days before the December bill. */
function before(days: number): string {
  return addDays(BILL.postedOn, -days);
}

describe("suggestParts", () => {
  it("fills in what was on the last two bills, and offers what was on one", () => {
    const past = history(
      splitBill("2026-10-15", [CLOUD, MUSIC]),
      splitBill("2026-11-14", [CLOUD, MUSIC, NOTES]),
    );

    expect(suggestParts(BILL, past)).toEqual({
      filledIn: [
        { name: "Cloud Storage 200 GB", amount: { minor: -299, currency: "USD" }, type: "spending", category: "Utilities & phone" },
        { name: "Musicbox Family", amount: { minor: -1699, currency: "USD" }, type: "spending", category: "Leisure & fitness" },
      ],
      offered: [
        { name: "Paper Notes", amount: { minor: -199, currency: "USD" }, type: "spending", category: "Shopping" },
      ],
    });
  });

  it("suggests nothing the first time, however well the total would fit", () => {
    // $20.98 is $0.99 + $19.99, and two other pairs of common prices.
    const bill = { ...BILL, amount: { minor: -2098, currency: "USD" } };

    expect(suggestParts(bill, history())).toEqual(NONE);
    expect(
      suggestParts(bill, history(splitBill(before(60), [["A", -99, "Education"], ["B", -1999, "Education"]]))),
    ).toEqual(NONE);
  });

  it.each([
    [24, false], [25, true], [35, true], [36, false],
    [349, false], [350, true], [380, true], [381, false],
  ])("last seen %i days before is due: %s", (days, due) => {
    expect(names(history(splitBill(before(days), [CLOUD])))).toEqual({
      filledIn: [],
      offered: due ? ["Cloud Storage 200 GB"] : [],
    });
  });

  it.each([
    [24, false], [25, true], [35, true], [36, false],
  ])("two bills %i days apart are a month apart: %s", (days, filled) => {
    const past = history(splitBill(before(30), [CLOUD]), splitBill(before(30 + days), [CLOUD]));

    expect(names(past)).toEqual(
      filled
        ? { filledIn: ["Cloud Storage 200 GB"], offered: [] }
        : { filledIn: [], offered: ["Cloud Storage 200 GB"] },
    );
  });

  it("finds the bill a month before the last one past a bill in between", () => {
    const past = history(
      splitBill(before(30), [CLOUD]),
      splitBill(before(40), [CLOUD]),
      splitBill(before(60), [CLOUD]),
    );

    expect(names(past).filledIn).toEqual(["Cloud Storage 200 GB"]);
  });

  it("offers a yearly purchase, and one seen a year and two years ago", () => {
    expect(names(history(splitBill(before(365), [CLOUD]))).offered).toHaveLength(1);
    expect(
      names(history(splitBill(before(365), [CLOUD]), splitBill(before(730), [CLOUD]))),
    ).toEqual({ filledIn: [], offered: ["Cloud Storage 200 GB"] });
  });

  it("only offers a monthly purchase that ended a year ago", () => {
    // Due by the yearly days, though it was on two bills a month apart.
    const past = history(splitBill(before(355), [CLOUD]), splitBill(before(385), [CLOUD]));

    expect(names(past)).toEqual({ filledIn: [], offered: ["Cloud Storage 200 GB"] });
  });

  it("fills in a monthly purchase that's due, however long it has run", () => {
    const past = history(
      ...[30, 60, 90, 355, 385].map((days) => splitBill(before(days), [CLOUD])),
    );

    expect(names(past)).toEqual({ filledIn: ["Cloud Storage 200 GB"], offered: [] });
  });

  it("doesn't suggest a purchase again when an earlier bill in the month has it", () => {
    const past = history(
      splitBill(before(60), [CLOUD, MUSIC]),
      splitBill(before(30), [CLOUD, MUSIC]),
      splitBill(before(12), [CLOUD]),
    );

    expect(names(past)).toEqual({ filledIn: ["Musicbox Family"], offered: [] });
  });

  it("doesn't suggest a purchase that another bill on the same day has", () => {
    const past = history(splitBill(before(30), [CLOUD]), splitBill(before(0), [CLOUD]));

    expect(names(past)).toEqual(NONE);
  });

  it("fills in the last price and category, not the older ones", () => {
    const past = history(
      splitBill(before(60), [["Musicbox Family", -1699, "Leisure & fitness"]]),
      splitBill(before(30), [["Musicbox Family", -1799, "Education"]]),
    );

    expect(suggestParts(BILL, past).filledIn).toEqual([
      { name: "Musicbox Family", amount: { minor: -1799, currency: "USD" }, type: "spending", category: "Education" },
    ]);
  });

  it("keeps a Personal part Personal", () => {
    const past = history(splitBill(before(30), [["Sky Chart", -499, null]]));

    expect(suggestParts(BILL, past).offered).toEqual([
      { name: "Sky Chart", amount: { minor: -499, currency: "USD" }, type: "personal", category: null },
    ]);
  });

  it.each([
    ["other capitals", "CLOUD storage 200 gb", true],
    ["extra spaces", "  Cloud  Storage\t200 GB ", true],
    ["a missing space", "CloudStorage 200 GB", false],
    ["another word", "Cloud Storage 2 TB", false],
    ["only the start", "Cloud Storage", false],
  ])("the same name with %s", (_name, older, same) => {
    const past = history(
      splitBill(before(60), [[older, -299, "Utilities & phone"]]),
      splitBill(before(30), [CLOUD]),
    );

    expect(names(past).filledIn).toEqual(same ? ["Cloud Storage 200 GB"] : []);
  });

  it.each<[string, PartSample, boolean]>([
    ["the same amount and category", [null, -999, "Education"], true],
    ["a blank name for one of them", ["  ", -999, "Education"], true],
    ["another amount", [null, -1099, "Education"], false],
    ["another category", [null, -999, "Shopping"], false],
    ["Personal in place of a category", [null, -999, null], false],
    ["a name on one of them", ["Lingo Learn", -999, "Education"], false],
  ])("matches parts with no name on %s", (_name, older, same) => {
    const past = history(
      splitBill(before(60), [older]),
      splitBill(before(30), [[null, -999, "Education"]]),
    );

    expect(suggestParts(BILL, past)[same ? "filledIn" : "offered"]).toEqual([
      { name: null, amount: { minor: -999, currency: "USD" }, type: "spending", category: "Education" },
    ]);
  });

  it("counts a bill that was never split as one part, named by its label", () => {
    expect(
      names(history(
        wholeBill(before(60), -1299, { name: "Lingo Learn" }),
        splitBill(before(30), [["Lingo Learn", -1299, "Education"], NOTES]),
      )),
    ).toEqual({ filledIn: ["Lingo Learn"], offered: ["Paper Notes"] });
  });

  // The same amount twice a month apart, as a whole bill or as a part of one.
  const whole = (days: number, name: string | null = null) => wholeBill(before(days), -1299, { name });
  const part = (days: number) => splitBill(before(days), [[null, -1299, "Education"]]);

  it.each<[string, Past, number[], number[]]>([
    ["never a whole bill with no name", history(whole(60), whole(30)), [], []],
    ["never one after a part like it", history(part(60), whole(30)), [], []],
    ["a part with no name as seen once, whatever whole bill was like it", history(whole(60), part(30)), [], [-1299]],
    ["a whole bill the owner labelled", history(whole(60, "Lingo Learn"), whole(30, "Lingo Learn")), [-1299], []],
  ])("suggests %s", (_name, past, filledIn, offered) => {
    const suggested = suggestParts(BILL, past);

    expect(suggested.filledIn.map(({ amount }) => amount.minor)).toEqual(filledIn);
    expect(suggested.offered.map(({ amount }) => amount.minor)).toEqual(offered);
  });

  it("suggests no visit of a shop the owner goes to twice a week, once one receipt was split", () => {
    const visits = [26, 29, 33, 352, 355, 359, 362, 366, 369, 373, 376, 380].map((days) =>
      wholeBill(before(days), -2000 - days),
    );
    const receipt = splitBill(before(12), [["Socks", -999, "Shopping"], [null, -2100, "Groceries"]]);

    expect(suggestParts(BILL, history(...visits, receipt))).toEqual(NONE);
  });

  describe("a purchase that a later bill in the month has", () => {
    // Review goes newest first, so the later bill is split first.
    const EARLY = { ...BILL, postedOn: "2026-12-10" };
    const onLater = (postedOn: string, sign = 1) =>
      history(
        splitBill("2026-10-15", [CLOUD, MUSIC]),
        splitBill("2026-11-14", [CLOUD, MUSIC]),
        splitBill(postedOn, [[" cloud storage  200 gb", -399 * sign, "Dining"], ["Scarf", -999 * sign, "Shopping"]]),
      );
    const suggested = (past: Past) => suggestParts(EARLY, past).filledIn.map(({ name }) => name);

    it("isn't suggested on the earlier one, and the others still are", () => {
      expect(suggested(onLater("2026-12-16"))).toEqual(["Musicbox Family"]);
      expect(suggestParts(EARLY, onLater("2026-12-16")).offered).toEqual([]);
    });

    it.each([
      [24, ["Musicbox Family"]],
      [25, ["Cloud Storage 200 GB", "Musicbox Family"]],
    ])("counts up to %i days later as this month: %j", (days, names) => {
      expect(suggested(onLater(addDays(EARLY.postedOn, days)))).toEqual(names);
    });

    it("doesn't count when that one is a refund", () => {
      expect(suggested(onLater("2026-12-16", -1))).toEqual(["Cloud Storage 200 GB", "Musicbox Family"]);
    });
  });

  it("doesn't suggest the whole charge as one part", () => {
    // The same bill every month, never split. A split needs two parts.
    const name = "Lingo Learn";
    const past = history(wholeBill("2026-10-16", -3796, { name }), wholeBill("2026-11-15", -3796, { name }));

    expect(suggestParts(BILL, past)).toEqual(NONE);
  });

  it.each([
    [3795, true],
    [3796, false],
    [3797, false],
  ])("a purchase of %i on a charge of 3796 is suggested: %s", (size, suggested) => {
    const refund = { ...BILL, amount: { minor: 3796, currency: "USD" } };

    expect(names(history(splitBill(before(30), [["A", -size, "Education"]]))).offered).toEqual(suggested ? ["A"] : []);
    expect(
      suggestParts(refund, history(splitBill(before(30), [["A", size, "Education"]]))).offered,
    ).toHaveLength(suggested ? 1 : 0);
  });

  it("counts a purchase once a bill, however often it's on it", () => {
    expect(names(history(splitBill(before(30), [CLOUD, CLOUD])))).toEqual({
      filledIn: [],
      offered: ["Cloud Storage 200 GB"],
    });
  });

  it.each<[string, Partial<ShopRow>]>([
    ["is hidden", { hidden: true }],
    ["has no type yet", { type: null, category: null }],
    ["is Spending with no category yet", { category: null }],
    ["is Income", { type: "income", category: null }],
    ["is in another currency", { amount: { minor: -1299, currency: "EUR" } }],
    ["is money back", { amount: { minor: 1299, currency: "USD" } }],
  ])("learns nothing from a bill that %s", (_name, change) => {
    const named = (extra: Partial<ShopRow> = {}) =>
      history(wholeBill(before(30), -1299, { name: "Lingo Learn", ...extra }));

    expect(names(named()).offered).toEqual(["Lingo Learn"]);
    expect(names(named(change))).toEqual(NONE);
  });

  it("goes by the earlier bill when a later one is already split", () => {
    const past = history(
      splitBill(before(30), [CLOUD]),
      splitBill(addDays(BILL.postedOn, 30), [["Cloud Storage 200 GB", -399, "Education"]]),
    );

    expect(suggestParts(BILL, past).offered.map(({ amount }) => amount.minor)).toEqual([-299]);
    expect(choiceForName("Cloud Storage 200 GB", BILL, past)?.category).toBe("Utilities & phone");
  });

  it("gives the same suggestions when the bill's own split is saved", () => {
    const past = history(
      splitBill(before(30), [CLOUD]),
      splitBill(before(0), [CLOUD, NOTES], { id: BILL.id }),
    );

    expect(names(past)).toEqual({ filledIn: [], offered: ["Cloud Storage 200 GB"] });
  });

  it("gives the same answer whatever order the rows come in", () => {
    const past = history(
      splitBill("2026-10-15", [CLOUD, MUSIC]),
      splitBill("2026-11-14", [CLOUD, MUSIC, NOTES]),
    );
    const reversed = { rows: [...past.rows].reverse(), parts: [...past.parts].reverse() };

    expect(suggestParts(BILL, reversed)).toEqual(suggestParts(BILL, past));
  });
});

describe("choiceForName", () => {
  const past = history(
    splitBill(before(200), [["Lingo Learn", -1299, "Shopping"]]),
    splitBill(before(100), [["Lingo Learn", -1299, "Education"], ["Sky Chart", -499, null], [null, -99, "Dining"]]),
  );

  it.each([
    ["Lingo Learn", { type: "spending", category: "Education" }],
    ["  lingo   LEARN ", { type: "spending", category: "Education" }],
    ["Sky Chart", { type: "personal", category: null }],
    ["Lingo", null],
    ["", null],
    ["   ", null],
  ])("for %j brings the last category it had, however long ago", (name, choice) => {
    expect(choiceForName(name, BILL, past)).toEqual(choice);
  });

  it("comes from the nearest later bill when no earlier one has the name", () => {
    // The owner works through Review newest first.
    const later = history(
      splitBill(addDays(BILL.postedOn, 64), [["Lingo Learn", -1299, "Shopping"]]),
      splitBill(addDays(BILL.postedOn, 32), [["Lingo Learn", -1299, "Education"]]),
    );

    expect(choiceForName("Lingo Learn", BILL, later)).toEqual({ type: "spending", category: "Education" });
    // The suggestions still go by earlier bills alone.
    expect(names(later)).toEqual(NONE);
  });

  it("comes from the newest earlier bill before any later one", () => {
    const both = history(
      splitBill(addDays(BILL.postedOn, 1), [["Lingo Learn", -1299, "Dining"]]),
      past,
    );

    expect(choiceForName("Lingo Learn", BILL, both)?.category).toBe("Education");
  });

  it("comes from a charge for its refund, and the other way round", () => {
    const refund = { ...BILL, amount: { minor: 1699, currency: "USD" } };
    const charged = history(splitBill(before(10), [MUSIC, CLOUD]));
    const refunded = history(splitBill(before(10), [["Musicbox Family", 1699, "Leisure & fitness"], ["Cloud Storage 200 GB", 299, "Utilities & phone"]]));
    const choice = { type: "spending", category: "Leisure & fitness" };

    expect(choiceForName("Musicbox Family", refund, charged)).toEqual(choice);
    expect(choiceForName("Musicbox Family", BILL, refunded)).toEqual(choice);
  });

  it.each<[string, Partial<ShopRow>]>([
    ["is hidden", { hidden: true }],
    ["is in another currency", { amount: { minor: -1299, currency: "EUR" } }],
    ["is the bill itself", { id: BILL.id }],
  ])("doesn't come from a bill that %s", (_name, change) => {
    const bill = history(wholeBill(before(5), -1299, { name: "Lingo Learn", ...change }));

    expect(choiceForName("Lingo Learn", BILL, bill)).toBeNull();
  });

  it("knows a label from a bill that was never split", () => {
    const whole = history(wholeBill(before(5), -1299, { name: "Lingo Learn" }));

    expect(choiceForName("lingo learn", BILL, whole)).toEqual({ type: "spending", category: "Education" });
  });
});

describe("datesSeen", () => {
  const past = history(
    splitBill("2026-10-15", [CLOUD, CLOUD, MUSIC]),
    splitBill("2026-11-14", [CLOUD, MUSIC, NOTES]),
    splitBill("2027-01-16", [CLOUD]),
  );
  const purchase = ([name, minor, category]: PartSample) => ({
    name,
    amount: { minor, currency: "USD" },
    type: "spending",
    category,
  });

  it("gives each earlier bill once, newest first, and no later one", () => {
    expect(datesSeen(purchase(CLOUD), BILL, past)).toEqual(["2026-11-14", "2026-10-15"]);
    expect(datesSeen(purchase(NOTES), BILL, past)).toEqual(["2026-11-14"]);
    expect(datesSeen(purchase(["Sky Chart", -499, null]), BILL, past)).toEqual([]);
  });

  it("goes by the name, or by the amount and category when neither has one", () => {
    expect(isSamePurchase(purchase(CLOUD), purchase([" cloud  storage 200 GB", -999, "Dining"]))).toBe(true);
    expect(isSamePurchase(purchase([null, -299, "Dining"]), purchase([null, -299, "Dining"]))).toBe(true);
    expect(isSamePurchase(purchase([null, -299, "Dining"]), purchase([null, -399, "Dining"]))).toBe(false);
  });
});

describe("namesUsed", () => {
  it("lists each name once, as it was last written, from split and labelled bills", () => {
    const past = history(
      splitBill("2026-10-15", [["CLOUD storage", -299, "Utilities & phone"], [null, -99, "Dining"]]),
      splitBill("2026-11-14", [["Cloud Storage", -299, "Utilities & phone"]]),
      wholeBill("2026-12-01", -1299, { name: "Lingo Learn" }),
      wholeBill("2026-12-02", -1299, { name: "Not This One", hidden: true }),
    );

    expect(namesUsed(BILL, past)).toEqual(["Cloud Storage", "Lingo Learn"]);
  });
});
