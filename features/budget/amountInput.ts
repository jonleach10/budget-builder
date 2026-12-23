import { MoneyError, parseMoney } from "@/lib/money";

export type AmountCheck =
  | { ok: true; minor: number | null }
  | { ok: false; message: string };

/**
 * The most one category can budget for a month: 10,000,000.00, in USD or EUR
 * cents. Adding up throws past `Number.MAX_SAFE_INTEGER`, which stops a month
 * from opening. At this limit, that takes millions of categories in any view.
 */
const MAX_AMOUNT_MINOR = 1_000_000_000;

const TOO_LARGE: AmountCheck = {
  ok: false,
  message: "Enter an amount of 10,000,000.00 or less.",
};

/**
 * Reads what was typed in a budget field. Blank means no amount. Both countries
 * use the US style, because that's how the screen shows amounts, EUR included.
 * The server action runs this again, so the screen's check is only a courtesy.
 */
export function checkAmount(text: string, currency: string): AmountCheck {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: true, minor: null };
  if (trimmed.startsWith("-")) {
    return { ok: false, message: "Enter an amount of 0.00 or more." };
  }

  try {
    const { minor } = parseMoney(trimmed, currency, "us");
    return minor > MAX_AMOUNT_MINOR ? TOO_LARGE : { ok: true, minor };
  } catch (error) {
    if (!(error instanceof MoneyError)) throw error;
    if (error.reason === "out-of-range") return TOO_LARGE;
    return { ok: false, message: "Enter an amount such as 450.00." };
  }
}
