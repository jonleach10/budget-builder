import type { ReactNode } from "react";
import { Info, TriangleAlert } from "lucide-react";
import { IntentLink } from "@/components/intent-link";

/** The review count and other messages that need no reply. */
export function InfoNotice({
  text,
  href = null,
}: {
  text: string;
  href?: string | null;
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-frost-wash px-4 py-3 text-body-sm text-moon-mist shadow-hairline">
      <Info
        className="size-4 shrink-0 text-signal-blue"
        strokeWidth={1.5}
        aria-hidden="true"
      />
      {href === null ? (
        <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
      ) : (
        <IntentLink
          href={href}
          className="rounded-sm text-foreground underline underline-offset-2 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-ring">
          {text}
        </IntentLink>
      )}
    </div>
  );
}

export function Meter({
  percent,
  label,
  over,
}: {
  percent: number;
  label: string;
  over: boolean;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className="h-1.5 overflow-hidden rounded-full bg-muted">
      <div
        className={`h-full rounded-full ${over ? "bg-ember-glow" : "bg-chart-1"}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

/** A negative amount carries an icon and its sign as well as the color. */
export function RemainingAmount({
  text,
  over,
  suffix = "",
}: {
  text: string;
  over: boolean;
  suffix?: string;
}) {
  if (!over) return <span>{`${text}${suffix}`}</span>;

  return (
    <span className="inline-flex items-center gap-1 text-ember-glow">
      <TriangleAlert
        className="size-4 shrink-0"
        strokeWidth={1.5}
        aria-hidden="true"
      />
      {`${text}${suffix}`}
    </span>
  );
}

export function AmountWithOriginal({
  line,
  counted = null,
}: {
  line: { amount: string; original: string | null };
  /** What counts of a payment that was paid back, under the bank's amounts. */
  counted?: string | null;
}) {
  return (
    <>
      <div className="tabular-nums">{line.amount}</div>
      {line.original !== null && (
        <div className="text-caption text-muted-foreground tabular-nums">
          {line.original}
        </div>
      )}
      {counted !== null && (
        <div className="text-caption text-moon-mist tabular-nums">{`${counted} counted`}</div>
      )}
    </>
  );
}

/** Glass with the faint grid, which is only for screens with no figures. */
export function EmptyPanel({
  heading: Heading = "h2",
  title,
  text,
  icon,
  children,
}: {
  /** "h1" when the panel is the whole page. */
  heading?: "h1" | "h2";
  title: string;
  text: string;
  icon?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-card px-6 py-16 text-center shadow-glass">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(var(--color-frost-wash)_1px,transparent_1px),linear-gradient(90deg,var(--color-frost-wash)_1px,transparent_1px)] bg-[size:80px_80px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]"
      />
      <div className="relative mx-auto flex max-w-[420px] flex-col items-center gap-3">
        {icon}
        <Heading className="text-body font-medium text-ice-highlight">{title}</Heading>
        <p className="text-body-sm text-moon-mist">{text}</p>
        {children}
      </div>
    </section>
  );
}

export function NoRatePanel({ message }: { message: string }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-glass md:p-6">
      <InfoNotice text={message} />
      <p className="text-body-sm text-moon-mist">
        The US and Germany views still show their own amounts.
      </p>
    </section>
  );
}
