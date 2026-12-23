"use client";

import { IntentLink } from "@/components/intent-link";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { choiceHref, monthFields, withFrom, withTo } from "./accountChoice";
import { useAccountChoice } from "./AccountChoices";
import type { PeriodControl as PeriodData } from "./accountScreenData";

/**
 * A native select of months. The phone one uses short months, such as "Sep 2026",
 * so From and To fit side by side. Only one of the two shows at a time.
 */
function MonthField({
  label,
  selected,
  months,
  onChoose,
}: {
  label: string;
  selected: string;
  months: ReturnType<typeof monthFields>["months"];
  onChoose: (month: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 md:flex-row md:items-center md:gap-3">
      <span
        aria-hidden="true"
        className="text-caption font-medium text-moon-mist md:text-body-sm md:font-normal">
        {label}
      </span>
      <NativeSelect
        aria-label={label}
        value={selected}
        className="md:hidden"
        onChange={(event) => onChoose(event.target.value)}>
        {months.map(({ month, shortLabel }) => (
          <option key={month} value={month}>
            {shortLabel}
          </option>
        ))}
      </NativeSelect>
      <NativeSelect
        aria-label={label}
        value={selected}
        className="hidden md:block md:w-[168px]"
        onChange={(event) => onChoose(event.target.value)}>
        {months.map(({ month, label: name }) => (
          <option key={month} value={month}>
            {name}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/**
 * The period lives in the address, so the shortcuts are links. Another period
 * needs its own rows, so a shortcut fetches its page ahead once the pointer or
 * focus comes to it. A shortcut is lit only when the page's From and To match it,
 * so it lights with the figures. On a phone the shortcuts go 2 x 2, in a pill
 * like every toggle, inset at the sides so the corner pills stay inside its ends.
 */
export function PeriodControl({ period }: { period: PeriodData }) {
  const { choice, open } = useAccountChoice();
  const { range, months } = monthFields(period, choice.period);
  const openPeriod = (next: typeof choice.period) =>
    open({ ...choice, period: next }, { scroll: false });

  return (
    <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-x-6">
      <nav
        aria-label="Period"
        className="grid grid-cols-2 gap-1 rounded-full bg-frost-wash px-3.5 py-[3px] shadow-hairline md:inline-flex md:gap-0.5 md:px-[3px]">
        {period.shortcuts.map(({ label, period: shortcut, lit }) => (
          <IntentLink
            key={label}
            href={choiceHref({ ...choice, period: shortcut })}
            scroll={false}
            // Only a plain click gets here, so one for a new tab still opens it.
            onNavigate={(event) => {
              event.preventDefault();
              openPeriod(shortcut);
            }}
            aria-current={lit ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center justify-center rounded-full px-2 text-body-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-[30px] md:px-3.5",
              lit ? "bg-accent text-white" : "text-moon-mist hover:text-white",
            )}>
            {label}
          </IntentLink>
        ))}
      </nav>
      <div className="grid grid-cols-2 gap-3 md:flex md:items-center">
        <MonthField
          label="From"
          selected={range.from}
          months={months}
          onChoose={(month) => openPeriod(withFrom(range, month))}
        />
        <MonthField
          label="To"
          selected={range.to}
          months={months}
          onChoose={(month) => openPeriod(withTo(range, month))}
        />
      </div>
    </div>
  );
}
