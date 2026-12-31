import { describe, expect, it } from "vitest";
import type { ShopHistory, ShopRow } from "./pastBills";
import {
  changeSplitForm,
  openSplitForm,
  partsToSave,
  viewSplitForm,
  type SplitForm,
  type SplitFormAction,
  type StoredDraft,
} from "./splitForm";
import type { SplitPart } from "./splitRows";

/** The design's bill, with made-up purchases. Nothing here is real. */
const BILL = {
  id: "december",
  postedOn: "2026-12-16",
  amount: { minor: -3796, currency: "USD" },
};
const CATEGORIES = ["utilities", "leisure", "education", "shopping"];

type PartSample = [name: string | null, minor: number, category: string | null];

const CLOUD: PartSample = ["Cloud Storage 200 GB", -299, "utilities"];
const MUSIC: PartSample = ["Musicbox Family", -1699, "leisure"];
const NOTES: PartSample = ["Paper Notes", -199, "shopping"];

/** Split bills of the same shop. A part with no category is Personal. */
function historyOf(bills: Record<string, readonly PartSample[]>): ShopHistory {
  const rows: ShopRow[] = [];
  const parts: SplitPart[] = [];
  for (const [postedOn, samples] of Object.entries(bills)) {
    const minor = samples.reduce((sum, [, amount]) => sum + amount, 0);
    rows.push({
      id: postedOn,
      postedOn,
      amount: { minor, currency: "USD" },
      type: "split",
      category: null,
      hidden: false,
      name: null,
    });
    samples.forEach(([name, amount, category], position) =>
      parts.push({
        id: `${postedOn}-${position}`,
        transactionId: postedOn,
        position,
        amount: { minor: amount, currency: "USD" },
        type: category === null ? "personal" : "spending",
        category,
        name,
      }),
    );
  }
  return { rows, parts };
}

/** Cloud and music were on both bills, and the notes on the last one alone. */
const TWO_BILLS = historyOf({
  "2026-10-15": [CLOUD, MUSIC],
  "2026-11-14": [CLOUD, MUSIC, NOTES],
});

const newForm = (bill = BILL) => openSplitForm(bill, null, CATEGORIES);

function after(form: SplitForm, ...actions: SplitFormAction[]): SplitForm {
  return actions.reduce(changeSplitForm, form);
}

/** A new form with these amounts typed, each with a category. */
function withAmounts(amounts: readonly string[], bill = BILL): SplitForm {
  let form = newForm(bill);
  amounts.forEach((amount, index) => {
    if (index > 0) form = after(form, { do: "add" });
    const key = form.parts[index].key;
    form = after(
      form,
      { do: "amount", key, amount },
      { do: "choice", key, choice: "shopping" },
    );
  });
  return form;
}

const amountsIn = (form: SplitForm) => form.parts.map(({ amount }) => amount);
const namesIn = (form: SplitForm) => form.parts.map(({ name }) => name);
const learnt = (history: ShopHistory, form = newForm()) =>
  after(form, { do: "learn", history });

describe("the design's $37.96 bill", () => {
  it("fills in two parts, takes two by hand and is ready to save", () => {
    let form = learnt(TWO_BILLS);
    expect(namesIn(form)).toEqual(["Cloud Storage 200 GB", "Musicbox Family"]);
    expect(amountsIn(form)).toEqual(["2.99", "16.99"]);
    expect(viewSplitForm(form)).toMatchObject({
      left: { minor: 1798, currency: "USD" },
      hint: "Add parts until nothing is left, then save.",
    });

    form = after(form, { do: "add" });
    const third = form.parts[2].key;
    expect(form.focus).toEqual({ to: "part", key: third });
    form = after(
      form,
      { do: "name", key: third, name: "Lingo Learn" },
      { do: "amount", key: third, amount: "12.99" },
      { do: "choice", key: third, choice: "education" },
    );
    expect(viewSplitForm(form).left.minor).toBe(499);

    form = after(form, { do: "addLeft" });
    const fourth = form.parts[3].key;
    expect(form.parts[3].amount).toBe("4.99");
    expect(form.focus).toEqual({ to: "part", key: fourth });
    expect(viewSplitForm(form).hint).toBe("Select a category for each part.");
    expect(partsToSave(form)).toBeNull();

    form = after(form, { do: "choice", key: fourth, choice: "personal" });
    expect(viewSplitForm(form)).toMatchObject({ left: { minor: 0 }, percent: 100, hint: null });
    expect(partsToSave(form)).toEqual([
      { storedId: null, amountMinor: -299, type: "spending", categoryId: "utilities", name: "Cloud Storage 200 GB" },
      { storedId: null, amountMinor: -1699, type: "spending", categoryId: "leisure", name: "Musicbox Family" },
      { storedId: null, amountMinor: -1299, type: "spending", categoryId: "education", name: "Lingo Learn" },
      { storedId: null, amountMinor: -499, type: "personal", categoryId: null, name: "" },
    ]);
  });

  it("is ready at once when every part is remembered", () => {
    const all: PartSample[] = [CLOUD, MUSIC, ["Lingo Learn", -1299, "education"], ["Sky Chart", -499, null]];
    const form = learnt(historyOf({ "2026-10-15": all, "2026-11-14": all }));

    expect(viewSplitForm(form).hint).toBeNull();
    expect(partsToSave(form)).toHaveLength(4);
  });
});

describe("what the shop's bills bring", () => {
  it("opens with one empty part, and stays that way with nothing to suggest", () => {
    const form = newForm();
    expect(form.parts).toHaveLength(1);
    expect(viewSplitForm(form)).toMatchObject({
      left: { minor: 3796 },
      percent: 0,
      hint: "A split needs at least 2 parts.",
      canAddLeft: false,
      offered: [],
    });

    expect(learnt(historyOf({})).parts).toEqual(form.parts);
  });

  it("says which bills a part came from, and keeps the first field's key", () => {
    const [cloud, music] = learnt(TWO_BILLS).parts;

    expect(cloud.key).toBe(newForm().parts[0].key);
    expect(cloud.seenOn).toEqual(["2026-11-14", "2026-10-15"]);
    expect(music.key).not.toBe(cloud.key);
  });

  it("offers what was seen once, until it's in the form", () => {
    const form = learnt(TWO_BILLS);
    const { offered } = viewSplitForm(form);
    expect(offered.map(({ part, seenOn }) => [part.name, seenOn])).toEqual([
      ["Paper Notes", ["2026-11-14"]],
    ]);

    const added = after(form, { do: "addSuggested", part: offered[0].part });
    expect(added.parts[2]).toMatchObject({ name: "Paper Notes", amount: "1.99", choice: "shopping", seenOn: ["2026-11-14"] });
    expect(added.focus).toEqual({ to: "add" });
    expect(viewSplitForm(added).offered).toEqual([]);
  });

  it("doesn't offer a suggestion again after it was renamed, and does once its part is gone", () => {
    const form = learnt(TWO_BILLS);
    const { key } = form.parts[0];
    const renamed = after(form, { do: "name", key, name: "Cloud Storage 2 TB" });
    const offered = (of: SplitForm) => viewSplitForm(of).offered.map(({ part }) => part.name);

    expect(offered(renamed)).toEqual(["Paper Notes"]);
    expect(offered(after(renamed, { do: "remove", key }))).toEqual(["Cloud Storage 200 GB", "Paper Notes"]);
  });

  it("doesn't offer one with no name again after its amount changed", () => {
    const parts: PartSample[] = [[null, -1000, "shopping"], ["Scarf", -400, "shopping"]];
    const bills = historyOf({ "2026-10-15": parts, "2026-11-14": parts });
    const form = learnt(bills, newForm({ ...BILL, amount: { minor: -1500, currency: "USD" } }));

    const given = after(form, { do: "give", key: form.parts[0].key });
    expect(amountsIn(given)).toEqual(["11.00", "4.00"]);
    expect(viewSplitForm(given).offered).toEqual([]);
    expect(viewSplitForm(after(form, { do: "spread" })).offered).toEqual([]);
  });

  it("only offers once the owner has typed, and keeps what they typed", () => {
    const typing = newForm();
    const form = learnt(
      TWO_BILLS,
      after(typing, { do: "name", key: typing.parts[0].key, name: "cloud  storage 200 gb" }),
    );

    expect(namesIn(form)).toEqual(["cloud  storage 200 gb"]);
    // The name was typed before the bills came, and its category comes with them.
    expect(form.parts[0].choice).toBe("utilities");
    expect(viewSplitForm(form).offered.map(({ part }) => part.name)).toEqual([
      "Musicbox Family",
      "Paper Notes",
    ]);
  });

  it("puts an offered part in the place of an empty one", () => {
    const touched = after(newForm(), { do: "add" });
    const form = learnt(TWO_BILLS, touched);
    const [{ part }] = viewSplitForm(form).offered;

    expect(namesIn(after(form, { do: "addSuggested", part }))).toEqual(["Cloud Storage 200 GB", ""]);
  });

  it("brings a name's category, and takes it back when the name changes", () => {
    let form = learnt(TWO_BILLS);
    form = after(form, { do: "add" });
    const { key } = form.parts[2];
    const choice = () => form.parts[2].choice;

    form = after(form, { do: "name", key, name: "paper notes" });
    expect(choice()).toBe("shopping");
    form = after(form, { do: "name", key, name: "paper notes 2" });
    expect(choice()).toBe("");
    form = after(
      form,
      { do: "choice", key, choice: "education" },
      { do: "name", key, name: "paper notes" },
    );
    expect(choice()).toBe("education");
  });

  it("keeps a suggested part's category when its name is corrected", () => {
    const form = learnt(TWO_BILLS);
    const { key } = form.parts[0];

    expect(after(form, { do: "name", key, name: "Cloud Storage 2 TB" }).parts[0].choice).toBe("utilities");
  });

  it("leaves a category that's gone for the owner to choose", () => {
    const form = after(openSplitForm(BILL, null, ["leisure"]), { do: "learn", history: TWO_BILLS });

    expect(form.parts.map(({ choice }) => choice)).toEqual(["", "leisure"]);
  });
});

describe("editing a split", () => {
  const STORED: StoredDraft[] = [
    { id: "part-a", name: "Paper Notes", type: "spending", categoryId: "shopping", minor: -1000 },
    { id: "part-b", name: null, type: "personal", categoryId: null, minor: -2796 },
  ];
  const editing = () => openSplitForm(BILL, STORED, CATEGORIES);

  it("starts from the stored parts and can be saved as it is", () => {
    expect(partsToSave(editing())).toEqual([
      { storedId: "part-a", amountMinor: -1000, type: "spending", categoryId: "shopping", name: "Paper Notes" },
      { storedId: "part-b", amountMinor: -2796, type: "personal", categoryId: null, name: "" },
    ]);
  });

  it("suggests no parts, and still knows a name's category", () => {
    let form = learnt(TWO_BILLS, editing());
    expect(namesIn(form)).toEqual(["Paper Notes", ""]);
    expect(viewSplitForm(form).offered).toEqual([]);

    form = after(form, { do: "add" });
    form = after(form, { do: "name", key: form.parts[2].key, name: "Musicbox Family" });
    expect(form.parts[2]).toMatchObject({ storedId: null, choice: "leisure" });
  });

  it("keeps each stored part's ID past a removal, for its trip", () => {
    let form = editing();
    form = after(form, { do: "remove", key: form.parts[0].key }, { do: "addLeft" });
    form = after(form, { do: "choice", key: form.parts[1].key, choice: "education" });

    expect(partsToSave(form)?.map(({ storedId, amountMinor }) => [storedId, amountMinor])).toEqual([
      ["part-b", -2796],
      [null, -1000],
    ]);
  });
});

describe("amounts", () => {
  it.each([
    ["", null],
    ["0", "Enter an amount above 0.00."],
    ["0.00", "Enter an amount above 0.00."],
    ["-3", "Enter an amount above 0.00."],
    ["abc", "Enter an amount such as 450.00."],
    ["1.999", "Enter an amount such as 450.00."],
    ["99999999", "Enter 10,000,000.00 or less."],
    ["1,234.50", null],
  ])("for %j says %j", (amount, error) => {
    const form = newForm();
    const typed = after(form, { do: "amount", key: form.parts[0].key, amount });

    expect(viewSplitForm(typed).parts[0].error).toBe(error);
  });

  it("asks for a missing amount when the others already add up", () => {
    const form = after(withAmounts(["30.00", "7.96"]), { do: "add" });

    expect(viewSplitForm(form).hint).toBe("Enter an amount for each part.");
    expect(partsToSave(form)).toBeNull();
  });

  it("gives a refund's parts the refund's sign", () => {
    const refund = { ...BILL, amount: { minor: 3796, currency: "USD" } };

    expect(partsToSave(withAmounts(["30.00", "7.96"], refund))?.map(({ amountMinor }) => amountMinor)).toEqual([3000, 796]);
  });

  it("puts what's left on the first part that has no amount", () => {
    let form = after(withAmounts(["30.00"]), { do: "add" });
    const waiting = form.parts[1].key;
    form = after(form, { do: "addLeft" });

    expect(amountsIn(form)).toEqual(["30.00", "7.96"]);
    expect(form.focus).toEqual({ to: "part", key: waiting });
    // Nothing is left now, so another click changes nothing.
    expect(after(form, { do: "addLeft" }).parts).toEqual(form.parts);
  });

  it("leaves one empty part when the last one is removed", () => {
    const form = withAmounts(["30.00"]);
    const { key } = form.parts[0];
    const cleared = after(form, { do: "remove", key });

    expect(amountsIn(cleared)).toEqual([""]);
    expect(cleared.parts[0].key).not.toBe(key);
    expect(cleared.focus).toEqual({ to: "add" });
  });
});

describe("Spread What's Left", () => {
  const charge = (minor: number) => ({ ...BILL, amount: { minor, currency: "USD" } });

  it("shares tax by size, to the cent, and then the split can be saved", () => {
    const form = withAmounts(["10.00", "20.00"], charge(-3247));
    expect(viewSplitForm(form).canSpread).toBe(true);

    const done = after(form, { do: "spread" });
    expect(amountsIn(done)).toEqual(["10.82", "21.65"]);
    expect(viewSplitForm(done).left.minor).toBe(0);
    expect(done.focus).toEqual({ to: "save" });
  });

  it.each([
    [["50.00", "50.00"], -11200, true],
    [["50.00", "50.00"], -11201, false],
    [["50.00", "50.00"], -10000, false],
    [["50.00", "50.00"], -9999, false],
    [["100.00"], -10100, false],
    [["50.00", "50.00", ""], -10100, false],
  ])("for %j of a charge of %i is offered: %s", (amounts, minor, offered) => {
    const form = withAmounts(amounts, charge(minor));

    expect(viewSplitForm(form).canSpread).toBe(offered);
    if (!offered) expect(amountsIn(after(form, { do: "spread" }))).toEqual(amounts);
  });
});

describe("Add Here", () => {
  /** Two suggested parts of $4.00 and $8.00, on a charge of this size. */
  function suggested(minor: number) {
    const parts: PartSample[] = [["A", -400, "shopping"], ["B", -800, "shopping"]];
    return learnt(
      historyOf({ "2026-10-15": parts, "2026-11-14": parts }),
      newForm({ ...BILL, amount: { minor, currency: "USD" } }),
    );
  }
  const canTake = (form: SplitForm) =>
    viewSplitForm(form).parts.map(({ canTakeLeft }) => canTakeLeft);

  it.each([
    [-1200, [false, false]],
    [-1300, [true, true]],
    [-1301, [false, true]],
    [-1400, [false, true]],
    [-1401, [false, false]],
  ])("on a charge of %i is offered under %j", (minor, offered) => {
    expect(canTake(suggested(minor))).toEqual(offered);
  });

  it("puts a price rise on the part it belongs to", () => {
    const form = suggested(-1300);
    const done = after(form, { do: "give", key: form.parts[1].key });

    expect(amountsIn(done)).toEqual(["4.00", "9.00"]);
    expect(done.focus).toEqual({ to: "save" });
  });

  it("isn't offered under a part typed by hand", () => {
    expect(canTake(withAmounts(["30.00", "7.00"]))).toEqual([false, false]);
  });
});

describe("where focus goes when a button settled the amounts", () => {
  const charge = { ...BILL, amount: { minor: -3247, currency: "USD" } };
  const ready = withAmounts(["10.00", "20.00"], charge);
  const [, second] = ready.parts;

  it("is Save, or the first category that's still missing", () => {
    expect(after(ready, { do: "spread" }).focus).toEqual({ to: "save" });

    const unsorted = after(ready, { do: "choice", key: second.key, choice: "" });
    expect(after(unsorted, { do: "spread" }).focus).toEqual({ to: "category", key: second.key });
  });

  it("is Add Part while there's still something left", () => {
    const [{ part }] = viewSplitForm(learnt(TWO_BILLS)).offered;

    expect(after(learnt(TWO_BILLS), { do: "addSuggested", part }).focus).toEqual({ to: "add" });
  });
});

describe("over the charge", () => {
  it("names the one suggested part that's exactly the amount over", () => {
    const form = learnt(TWO_BILLS, newForm({ ...BILL, amount: { minor: -1699, currency: "USD" } }));
    // A purchase as large as the charge is never suggested, so only the cloud storage is.
    expect(namesIn(form)).toEqual(["Cloud Storage 200 GB"]);

    const over = after(
      after(form, { do: "add" }),
      { do: "amount", key: form.nextKey, amount: "16.99" },
    );
    expect(viewSplitForm(over)).toMatchObject({
      left: { minor: -299 },
      percent: 100,
      hint: "Lower an amount or remove a part.",
      overBy: 0,
      canAddLeft: false,
    });
  });

  it("names none of two that both fit, and none typed by hand", () => {
    const same: PartSample[] = [["A", -299, "shopping"], ["B", -299, "shopping"]];
    const form = learnt(historyOf({ "2026-10-15": same, "2026-11-14": same }), newForm({ ...BILL, amount: { minor: -300, currency: "USD" } }));
    const over = after(form, { do: "amount", key: form.parts[0].key, amount: "3.00" });
    expect(viewSplitForm(over)).toMatchObject({ left: { minor: -299 }, overBy: 1 });

    const third = after(over, { do: "add" });
    const both = after(
      third,
      { do: "amount", key: form.parts[0].key, amount: "2.99" },
      { do: "amount", key: third.parts[2].key, amount: "0.01" },
    );
    expect(viewSplitForm(both)).toMatchObject({ left: { minor: -299 }, overBy: null });
    expect(viewSplitForm(withAmounts(["37.96", "5.00"])).overBy).toBeNull();
  });

  it("takes a cent of rounded tax off the largest part in one step", () => {
    const form = withAmounts(["10.00", "20.00", "7.97"]);
    expect(viewSplitForm(form).canTakeOff).toBe(true);

    const done = after(form, { do: "takeOff" });
    expect(amountsIn(done)).toEqual(["10.00", "19.99", "7.97"]);
    expect(done.focus).toEqual({ to: "save" });
  });

  it.each([
    [["20.00", "17.97"], true],
    [["20.00", "17.98"], false],
    [["20.00", "10.00", "7.98"], true],
    [["20.00", "10.00", "7.99"], false],
    [["20.00", "17.96"], false],
    [["37.97"], true],
  ])("for %j is offered: %s", (amounts, offered) => {
    const form = withAmounts(amounts);

    expect(viewSplitForm(form).canTakeOff).toBe(offered);
    if (!offered) expect(amountsIn(after(form, { do: "takeOff" }))).toEqual(amounts);
  });
});
