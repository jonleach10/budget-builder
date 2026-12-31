export type TransactionType =
  | "spending"
  | "income"
  | "transfer"
  | "saved"
  | "personal"
  | "reimbursement"
  /** Its parts have the types and categories that count. */
  | "split";

export function countsAgainstBudget(type: TransactionType): boolean {
  return type === "spending";
}
