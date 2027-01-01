import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SinceLastMonth } from "./sinceLastMonth";

type Change = NonNullable<SinceLastMonth["change"]>;

function InfoLine({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2.5 text-body-sm text-moon-mist">
      <Info
        className="mt-0.5 size-4 shrink-0 text-signal-blue"
        strokeWidth={1.5}
        aria-hidden="true"
      />
      <span className="min-w-0">{text}</span>
    </p>
  );
}

function SmallNote({ text }: { text: string }) {
  return <p className="text-caption text-muted-foreground">{text}</p>;
}

/** The parts, one under another, so they read as a sum. */
function Lines({ lines }: { lines: Change["lines"] }) {
  return (
    <ul className="border-t border-border">
      {lines.map(({ label, caption, amount, isZero }) => (
        <li
          key={label}
          className="flex items-start justify-between gap-4 border-b border-border py-3 text-body-sm last:border-b-0 last:pb-0">
          <div className="min-w-0">
            <div className="text-foreground">{label}</div>
            {caption !== null && (
              <div className="mt-0.5 text-caption text-muted-foreground">{caption}</div>
            )}
          </div>
          <div
            className={cn(
              "shrink-0 text-right font-medium tabular-nums",
              isZero ? "text-muted-foreground" : "text-moon-mist",
            )}>
            {amount}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * How much Combined's Spent changed since last month, and why. No amount is
 * colored: spending more isn't the same as being over budget.
 */
export function SinceLastMonthCard({ card }: { card: SinceLastMonth }) {
  const { comparedWith, change, message, review } = card;
  return (
    <section
      aria-label="Since last month"
      className="flex flex-col gap-4 rounded-2xl bg-card p-4 shadow-glass md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-body font-medium text-ice-highlight">Since Last Month</h2>
        <span className="text-caption text-muted-foreground">{comparedWith}</span>
      </div>
      {message !== null && <InfoLine text={message} />}
      {change !== null && (
        <>
          {change.soFar !== null && <InfoLine text={change.soFar} />}
          <div>
            <div className="text-heading font-medium text-ice-highlight tabular-nums">
              {change.amount}
            </div>
            <div className="mt-1 text-caption text-muted-foreground">{change.caption}</div>
          </div>
          {change.lines.length > 0 && <Lines lines={change.lines} />}
          {change.leftOut !== null && <SmallNote text={change.leftOut} />}
          {change.hint !== null && <InfoLine text={change.hint} />}
        </>
      )}
      {review !== null && <SmallNote text={review} />}
    </section>
  );
}
