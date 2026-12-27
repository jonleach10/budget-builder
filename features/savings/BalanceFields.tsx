import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { glassField } from "@/components/ui/native-select";
import { FieldError } from "@/components/ui/notice";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { BalanceErrors } from "./balanceInput";

/** What's in the two fields, as typed. */
export type TypedBalance = { date: string; amount: string };

const WRONG = "ring-1 ring-ember-glow/25 ring-inset";

/** The day and the amount of one balance, for a new one and for a correction. */
export function BalanceFields({
  id,
  currency,
  typed,
  errors,
  onChange,
  className,
}: {
  id: string;
  currency: string;
  typed: TypedBalance;
  errors: BalanceErrors;
  onChange: (typed: TypedBalance) => void;
  className: string;
}) {
  const symbol = formatMoney({ minor: 0, currency }).replace(/[\d.,]+/, "");
  return (
    <div className={cn("grid items-start gap-3", className)}>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${id}-date`} className="text-caption text-moon-mist">
          Date
        </Label>
        <Input
          id={`${id}-date`}
          type="date"
          className={cn(glassField, "scheme-dark", errors.date !== undefined && WRONG)}
          value={typed.date}
          aria-invalid={errors.date !== undefined}
          aria-describedby={`${id}-date-error`}
          onChange={(event) => onChange({ ...typed, date: event.target.value })}
        />
        <FieldError id={`${id}-date-error`} message={errors.date ?? null} />
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${id}-amount`} className="text-caption text-moon-mist">
          Amount
        </Label>
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-body-sm text-moon-mist">
            {symbol}
          </span>
          <Input
            id={`${id}-amount`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="9,850.00"
            className={cn(
              glassField,
              "pl-7 text-right tabular-nums",
              errors.amount !== undefined && WRONG,
            )}
            value={typed.amount}
            aria-invalid={errors.amount !== undefined}
            aria-describedby={`${id}-amount-error`}
            onChange={(event) => onChange({ ...typed, amount: event.target.value })}
          />
        </div>
        <FieldError id={`${id}-amount-error`} message={errors.amount ?? null} />
      </div>
    </div>
  );
}
