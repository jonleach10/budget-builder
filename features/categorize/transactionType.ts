export type TransactionType =
  | "spending"
  | "income"
  | "transfer"
  | "saved"
  | "personal"
  | "reimbursement";

export function countsAgainstBudget(type: TransactionType): boolean {
  return type === "spending";
}
