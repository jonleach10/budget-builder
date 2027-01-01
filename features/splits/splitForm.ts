import { checkAmount } from "@/features/budget/amountInput";
import { hasText } from "@/features/categorize/text";
import type { RowTrip } from "@/features/trips/rowTrip";
import { formatPlainAmount, type Money } from "@/lib/money";
import { checkSplit, spreadLeft } from "./checkSplit";
import {
  choiceForName,
  datesSeen,
  isSamePurchase,
  suggestParts,
  type Bill,
  type PartChoice,
  type ShopHistory,
  type SuggestedPart,
} from "./pastBills";
import { shownTrip, type PartTrips } from "./partTrips";

/** What a part's category menu holds for a part that stays out of the budget. */
export const PERSONAL_CHOICE = "personal";

/** One part as it's typed, before anything is saved. */
export type DraftPart = {
  /** Stays the same while the form is open, so a field keeps its focus. */
  key: number;
  /** The stored part it came from. Null for a new one. */
  storedId: string | null;
  name: string;
  /** As typed, with no sign. */
  amount: string;
  /** A category's ID, `PERSONAL_CHOICE`, or "" while nothing is chosen. */
  choice: string;
  /** Filled in from the name, so another name can fill in another. */
  isAutoChoice: boolean;
  /** What it was filled in from, whatever was typed over it since. Null for any other part. */
  suggestion: SuggestedPart | null;
  /** The earlier bills that suggestion was on, newest first. */
  seenOn: readonly string[];
  /** The trip the owner chose, or null for none. Left out while the part has the one it came with. */
  chosenTrip?: RowTrip | null;
};

/** Where focus goes when a button is replaced or its part is gone. A new object each time. */
type Focus =
  | { to: "part" | "category"; key: number }
  | { to: "add" }
  | { to: "save" };

export type SplitForm = {
  bill: Bill;
  /** Not split yet. Only then are parts suggested. */
  isNew: boolean;
  /** The categories that can be chosen, by ID. */
  categoryIds: readonly string[];
  /** The shop's other bills. Null until they've loaded, or when they can't be. */
  history: ShopHistory | null;
  /** Read with them, and null while they aren't there or can't be read. */
  trips: PartTrips | null;
  parts: readonly DraftPart[];
  nextKey: number;
  /** The owner has changed something, so suggestions no longer fill themselves in. */
  isTouched: boolean;
  /** How many parts the shop's bills filled in. */
  filledIn: number;
  focus: Focus | null;
};

/** A part as it's stored, for the form to start from. */
export type StoredDraft = {
  id: string;
  name: string | null;
  type: string;
  categoryId: string | null;
  /** Signed as the bank's. */
  minor: number;
};

export type SplitFormAction =
  | { do: "name"; key: number; name: string }
  | { do: "amount"; key: number; amount: string }
  | { do: "choice"; key: number; choice: string }
  | { do: "trip"; key: number; trip: RowTrip | null }
  | { do: "remove"; key: number }
  /** Puts what's left on this part. */
  | { do: "give"; key: number }
  | { do: "add" }
  | { do: "addLeft" }
  | { do: "addSuggested"; part: SuggestedPart }
  | { do: "spread" }
  | { do: "takeOff" }
  | { do: "learn"; history: ShopHistory; trips?: PartTrips | null };

type Fields = Partial<Omit<DraftPart, "key">>;

function draft(key: number, fields: Fields = {}): DraftPart {
  return {
    key,
    storedId: null,
    name: "",
    amount: "",
    choice: "",
    isAutoChoice: false,
    suggestion: null,
    seenOn: [],
    ...fields,
  };
}

/** What a field shows for an amount. The bank's sign is the charge's, so it isn't typed. */
function plain({ minor, currency }: Money): string {
  return formatPlainAmount({ minor: Math.abs(minor), currency });
}

/** A category that's gone since is left for the owner to choose again. */
function choiceOf({ type, category }: PartChoice, known: readonly string[]): string {
  if (type === "personal") return PERSONAL_CHOICE;
  return category !== null && known.includes(category) ? category : "";
}

function choiceToPart(choice: string): PartChoice {
  return choice === PERSONAL_CHOICE
    ? { type: "personal", category: null }
    : { type: "spending", category: choice === "" ? null : choice };
}

/** The form for a charge, with its stored parts, or one empty part when it isn't split. */
export function openSplitForm(
  bill: Bill,
  stored: readonly StoredDraft[] | null,
  categoryIds: readonly string[],
): SplitForm {
  const { currency } = bill.amount;
  const parts =
    stored === null
      ? [draft(1)]
      : stored.map(({ id, name, type, categoryId, minor }, index) =>
          draft(index + 1, {
            storedId: id,
            name: name ?? "",
            amount: plain({ minor, currency }),
            choice: choiceOf({ type, category: categoryId }, categoryIds),
          }),
        );
  return {
    bill,
    isNew: stored === null,
    categoryIds,
    history: null,
    trips: null,
    parts,
    nextKey: parts.length + 1,
    isTouched: false,
    filledIn: 0,
    focus: null,
  };
}

type TypedAmount = {
  /** Signed as the bank's, or null while the field is empty or can't be read. */
  minor: number | null;
  /** What's wrong with what was typed. */
  error: string | null;
};

const NOT_ABOVE_ZERO: TypedAmount = { minor: null, error: "Enter an amount above 0.00." };

function typedAmount(text: string, bill: Bill): TypedAmount {
  // A budget can be 0.00, so the shared check would ask for "0.00 or more".
  if (text.trim().startsWith("-")) return NOT_ABOVE_ZERO;

  const check = checkAmount(text, bill.amount.currency);
  if (!check.ok) return { minor: null, error: check.message };
  if (check.minor === null) return { minor: null, error: null };
  if (check.minor === 0) return NOT_ABOVE_ZERO;
  return { minor: bill.amount.minor < 0 ? -check.minor : check.minor, error: null };
}

type Sums = {
  /** Each part's amount, in their order. */
  typed: TypedAmount[];
  /** Above zero is still to split, and below zero is over the charge. */
  left: number;
  /** What the parts add up to, with no sign. */
  used: number;
  /** Every part has an amount. */
  isComplete: boolean;
};

function sumsOf({ bill, parts }: Pick<SplitForm, "bill" | "parts">): Sums {
  const typed = parts.map(({ amount }) => typedAmount(amount, bill));
  const { currency } = bill.amount;
  const amounts = typed.flatMap(({ minor }) => (minor === null ? [] : [{ minor, currency }]));
  const left = checkSplit(bill.amount, amounts).left.minor;
  return {
    typed,
    left,
    used: Math.abs(bill.amount.minor) - left,
    isComplete: amounts.length === parts.length,
  };
}

/** What's left has to be at most this much of the parts to be spread, such as tax. */
const SPREAD_PERCENT = 12;
/** What's left has to be at most a quarter of a suggested part, such as a new price. */
const GIVE_TIMES = 4;

function canSpread({ typed, left, used, isComplete }: Sums): boolean {
  return (
    isComplete && typed.length > 1 && left > 0 && left * 100 <= used * SPREAD_PERCENT
  );
}

function canGive(part: DraftPart, { minor }: TypedAmount, left: number): boolean {
  return (
    part.seenOn.length > 0 &&
    minor !== null &&
    left > 0 &&
    left * GIVE_TIMES <= Math.abs(minor)
  );
}

/** Rounding each part's tax by itself is off by at most half a cent a part. */
function canTakeOff({ typed, left, isComplete }: Sums): boolean {
  const over = -left;
  return (
    isComplete &&
    over > 0 &&
    over <= Math.floor((typed.length + 1) / 2) &&
    typed.some(({ minor }) => Math.abs(minor ?? 0) > over)
  );
}

function isEmpty({ name, amount, choice }: DraftPart): boolean {
  return name.trim() === "" && amount.trim() === "" && choice === "";
}

function change(form: SplitForm, key: number, fields: Fields): SplitForm {
  return {
    ...form,
    parts: form.parts.map((part) => (part.key === key ? { ...part, ...fields } : part)),
  };
}

/** Whether every part is ready, so Save Split can be selected. */
function isReady(form: SplitForm, { left, isComplete }: Sums): boolean {
  return (
    form.parts.length > 1 &&
    left === 0 &&
    isComplete &&
    form.parts.every(({ choice }) => choice !== "")
  );
}

/** What a button that settles the amounts leaves to do, because it goes away with that. */
function nextStep(form: SplitForm): Focus {
  const sums = sumsOf(form);
  if (isReady(form, sums)) return { to: "save" };

  const unsorted = form.parts.find(({ choice }) => choice === "");
  return unsorted !== undefined && sums.left === 0 && sums.isComplete
    ? { to: "category", key: unsorted.key }
    : { to: "add" };
}

function thenNextStep(form: SplitForm): SplitForm {
  return { ...form, focus: nextStep(form) };
}

function addPart(form: SplitForm, fields: Fields = {}): SplitForm {
  const key = form.nextKey;
  return {
    ...form,
    parts: [...form.parts, draft(key, fields)],
    nextKey: key + 1,
    focus: { to: "part", key },
  };
}

/** Goes to the first part with no amount, if there's one, such as the empty one. */
function addLeft(form: SplitForm): SplitForm {
  const { left } = sumsOf(form);
  if (left <= 0) return form;

  const amount = plain({ minor: left, currency: form.bill.amount.currency });
  const waiting = form.parts.find((part) => part.amount.trim() === "");
  return waiting === undefined
    ? addPart(form, { amount })
    : {
        ...change(form, waiting.key, { amount }),
        focus: { to: "part", key: waiting.key },
      };
}

function fromSuggestion(
  part: SuggestedPart,
  { bill, history, categoryIds }: SplitForm,
): Fields {
  return {
    name: part.name ?? "",
    amount: plain(part.amount),
    choice: choiceOf(part, categoryIds),
    suggestion: part,
    seenOn: history === null ? [] : datesSeen(part, bill, history),
  };
}

function addSuggested(form: SplitForm, part: SuggestedPart): SplitForm {
  const fields = fromSuggestion(part, form);
  const empty = form.parts.find(isEmpty);
  const added =
    empty === undefined ? addPart(form, fields) : change(form, empty.key, fields);
  return thenNextStep(added);
}

function remove(form: SplitForm, key: number): SplitForm {
  const parts = form.parts.filter((part) => part.key !== key);
  const isLast = parts.length === 0;
  return {
    ...form,
    parts: isLast ? [draft(form.nextKey)] : parts,
    nextKey: form.nextKey + (isLast ? 1 : 0),
    focus: { to: "add" },
  };
}

/** Changes amounts by position. Signed or not, because no field shows a sign. */
function withAmounts(form: SplitForm, minors: readonly number[]): SplitForm {
  const { currency } = form.bill.amount;
  return thenNextStep({
    ...form,
    parts: form.parts.map((part, index) => ({
      ...part,
      amount: plain({ minor: minors[index], currency }),
    })),
  });
}

function spread(form: SplitForm): SplitForm {
  const sums = sumsOf(form);
  if (!canSpread(sums)) return form;

  const { currency } = form.bill.amount;
  const amounts = sums.typed.map(({ minor }) => ({ minor: minor ?? 0, currency }));
  return withAmounts(
    form,
    spreadLeft(form.bill.amount, amounts).map(({ minor }) => minor),
  );
}

function takeOff(form: SplitForm): SplitForm {
  const sums = sumsOf(form);
  if (!canTakeOff(sums)) return form;

  const sizes = sums.typed.map(({ minor }) => Math.abs(minor ?? 0));
  const largest = sizes.indexOf(Math.max(...sizes));
  return withAmounts(
    form,
    sizes.map((size, index) => (index === largest ? size + sums.left : size)),
  );
}

function give(form: SplitForm, key: number): SplitForm {
  const { typed, left } = sumsOf(form);
  const index = form.parts.findIndex((part) => part.key === key);
  const minor = index === -1 ? null : typed[index].minor;
  if (minor === null || left <= 0) return form;

  const amount = plain({
    minor: Math.abs(minor) + left,
    currency: form.bill.amount.currency,
  });
  return thenNextStep(change(form, key, { amount }));
}

/** Only fills in a category that the owner hasn't chosen by hand. */
function withKnownChoice(part: DraftPart, form: SplitForm): DraftPart {
  if (part.choice !== "" && !part.isAutoChoice) return part;

  const known =
    form.history === null ? null : choiceForName(part.name, form.bill, form.history);
  const choice = known === null ? "" : choiceOf(known, form.categoryIds);
  return { ...part, choice, isAutoChoice: choice !== "" };
}

function rename(form: SplitForm, key: number, name: string): SplitForm {
  return {
    ...form,
    parts: form.parts.map((part) =>
      part.key === key ? withKnownChoice({ ...part, name }, form) : part,
    ),
  };
}

/**
 * Takes in the shop's bills, which come after the form has opened. What the owner
 * typed meanwhile stays, and then the parts are only offered. The first suggestion
 * takes the empty part's place, so a field that has focus keeps it.
 */
function learn(form: SplitForm, history: ShopHistory, trips: PartTrips | null): SplitForm {
  const informed = { ...form, history, trips };
  const { filledIn } = suggestParts(form.bill, history);
  if (!form.isNew || form.isTouched || filledIn.length === 0) {
    return {
      ...informed,
      parts: form.parts.map((part) => withKnownChoice(part, informed)),
    };
  }

  const [empty] = form.parts;
  return {
    ...informed,
    parts: filledIn.map((part, index) =>
      draft(
        index === 0 ? empty.key : form.nextKey + index - 1,
        fromSuggestion(part, informed),
      ),
    ),
    nextKey: form.nextKey + filledIn.length - 1,
    filledIn: filledIn.length,
  };
}

function changed(form: SplitForm, action: SplitFormAction): SplitForm {
  switch (action.do) {
    case "name":
      return rename(form, action.key, action.name);
    case "amount":
      return change(form, action.key, { amount: action.amount });
    case "choice":
      return change(form, action.key, { choice: action.choice, isAutoChoice: false });
    case "trip":
      return change(form, action.key, { chosenTrip: action.trip });
    case "remove":
      return remove(form, action.key);
    case "give":
      return give(form, action.key);
    case "add":
      return addPart(form);
    case "addLeft":
      return addLeft(form);
    case "addSuggested":
      return addSuggested(form, action.part);
    case "spread":
      return spread(form);
    case "takeOff":
      return takeOff(form);
    case "learn":
      return learn(form, action.history, action.trips ?? null);
  }
}

/** Every change to the form, one at a time, as `useReducer` takes them. */
export function changeSplitForm(form: SplitForm, action: SplitFormAction): SplitForm {
  const next = changed(form, action);
  return action.do === "learn" ? next : { ...next, isTouched: true };
}

type OfferedPart = { part: SuggestedPart; seenOn: readonly string[] };

export type SplitView = {
  /** Above zero is still to split, and below zero is over the charge. */
  left: Money;
  /** How much of the charge the parts cover, from 0 to 100. */
  percent: number;
  /** One for each part, in their order. */
  parts: {
    /** What's wrong with the amount typed. */
    error: string | null;
    /** Add Here can be offered under it. */
    canTakeLeft: boolean;
    /** The one a save sends. Null for none, and until the trips are read. */
    trip: RowTrip | null;
  }[];
  /** Why it can't be saved yet, or null when it can. */
  hint: string | null;
  /** The one suggested part that's exactly the amount over, by position. */
  overBy: number | null;
  canAddLeft: boolean;
  canSpread: boolean;
  canTakeOff: boolean;
  /** What the shop's bills suggest and the form doesn't have. */
  offered: OfferedPart[];
};

function hintFor(form: SplitForm, { left, isComplete }: Sums): string | null {
  if (form.parts.length < 2) return "A split needs at least 2 parts.";
  if (left < 0) return "Lower an amount or remove a part.";
  if (left > 0) return "Add parts until nothing is left, then save.";
  if (!isComplete) return "Enter an amount for each part.";
  if (form.parts.some(({ choice }) => choice === "")) {
    return "Select a category for each part.";
  }
  return null;
}

/** Two of the same amount could each be the one that's gone, so neither is named. */
function partThatsOver({ parts }: SplitForm, { typed, left }: Sums): number | null {
  if (left >= 0) return null;
  const matches = parts.flatMap(({ seenOn }, index) =>
    seenOn.length > 0 && Math.abs(typed[index].minor ?? 0) === -left ? [index] : [],
  );
  return matches.length === 1 ? matches[0] : null;
}

/**
 * A purchase the form already has isn't offered again: one that filled in a part,
 * also after that part was renamed or got another amount, or one typed by hand.
 */
function offeredTo(form: SplitForm, { typed }: Sums): OfferedPart[] {
  const { bill, history, parts, isNew } = form;
  if (!isNew || history === null) return [];

  const { filledIn, offered } = suggestParts(bill, history);
  const inForm = parts.flatMap(({ name, choice, suggestion }, index): SuggestedPart[] => {
    const now = {
      name: hasText(name) ? name : null,
      amount: { minor: typed[index].minor ?? 0, currency: bill.amount.currency },
      ...choiceToPart(choice),
    };
    return suggestion === null ? [now] : [now, suggestion];
  });
  return [...filledIn, ...offered]
    .filter((part) => !inForm.some((mine) => isSamePurchase(mine, part)))
    .map((part) => ({ part, seenOn: datesSeen(part, bill, history) }));
}

/** Everything the form shows that follows from what's typed. */
export function viewSplitForm(form: SplitForm): SplitView {
  const sums = sumsOf(form);
  const { typed, left, used } = sums;
  const total = Math.abs(form.bill.amount.minor);
  return {
    left: { minor: left, currency: form.bill.amount.currency },
    percent: Math.min(100, Math.round((used / total) * 100)),
    parts: form.parts.map((part, index) => ({
      error: typed[index].error,
      canTakeLeft: canGive(part, typed[index], left),
      trip: shownTrip(part, form.trips),
    })),
    hint: hintFor(form, sums),
    overBy: partThatsOver(form, sums),
    canAddLeft: left > 0 && used > 0,
    canSpread: canSpread(sums),
    canTakeOff: canTakeOff(sums),
    offered: offeredTo(form, sums),
  };
}

/** A part as a save sends it. */
export type PartToSave = {
  /** The stored part it replaces. Null for a new one. */
  storedId: string | null;
  /**
   * The trip the form shows, or null for none, whether the owner chose it or not. Left
   * out only while the trips aren't read: a stored part then keeps its own, and a new
   * one gets the row's or the shared one.
   */
  trip?: RowTrip | null;
  /** Signed as the bank's. */
  amountMinor: number;
  type: "spending" | "personal";
  categoryId: string | null;
  name: string;
};

/** The parts to save, or null while the form isn't ready. */
export function partsToSave(form: SplitForm): PartToSave[] | null {
  const sums = sumsOf(form);
  if (!isReady(form, sums)) return null;
  return form.parts.map(({ storedId, name, choice, chosenTrip }, index) => ({
    storedId,
    ...(form.trips === null ? {} : { trip: shownTrip({ storedId, chosenTrip }, form.trips) }),
    amountMinor: sums.typed[index].minor ?? 0,
    type: choice === PERSONAL_CHOICE ? "personal" : "spending",
    categoryId: choice === PERSONAL_CHOICE ? null : choice,
    name,
  }));
}
