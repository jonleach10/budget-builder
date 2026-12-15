import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Placeholders for a screen while its data loads. Each keeps the real screen's
 * boxes, so nothing moves when the data arrives. Server components only, so a
 * skeleton adds no JavaScript to the page.
 *
 * No route mounts these as its loading.tsx now. A Suspense fallback makes React
 * hold the content back until 300 ms after the fallback first showed (the
 * client's FALLBACK_THROTTLE_MS, and `$RT+300` in the streaming runtime), and
 * every screen's data lands well before that, so a skeleton made each click and
 * each full load slower. The sidebar's pending hint gives the click its
 * feedback instead. Mount one again only for a screen whose data takes longer
 * than about 300 ms.
 */

/** One placeholder shape. It pulses, and holds still when reduced motion is set. */
export function Bone({ className }: { className?: string }) {
  return (
    <Skeleton
      aria-hidden="true"
      className={cn("shrink-0 motion-reduce:animate-none", className)}
    />
  );
}

/**
 * A line of text. The wrapper takes the text's type class, so the line is as
 * tall as the real text would be, and the bar sits inside it.
 */
export function TextBone({
  type,
  width,
  className,
}: {
  type: string;
  width: string;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={cn(type, className)}>
      <Bone className={cn("inline-block h-[0.8em] align-middle", width)} />
    </div>
  );
}

/** A glass card, as the screens use for every panel. */
export function GlassBone({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn("rounded-2xl bg-card shadow-glass", className)}>
      {children}
    </div>
  );
}

/** A pill button: 44px on a phone, 36px from md up, as OutlineButton and Button. */
export function ButtonBone({ className }: { className?: string }) {
  return <Bone className={cn("h-11 rounded-full md:h-9", className)} />;
}

/** A glass field or select: 44px on a phone, 36px from md up. */
export function FieldBone({ className }: { className?: string }) {
  return <Bone className={cn("h-11 rounded-md md:h-9", className)} />;
}

/** The month arrows and name, as MonthControl lays them out. */
export function MonthControlBone() {
  return (
    <div
      aria-hidden="true"
      className="flex items-center justify-between gap-1 md:inline-flex">
      <Bone className="size-11 rounded-full md:size-8" />
      <div className="flex min-w-28 justify-center text-body-sm">
        <TextBone type="text-body-sm" width="w-24" />
      </div>
      <Bone className="size-11 rounded-full md:size-8" />
    </div>
  );
}

/**
 * A row of toggle pills, two by two on a phone, as the Review Inbox tabs and
 * the Accounts period shortcuts. Only for toggles every owner sees.
 */
export function TogglePillsBone({ count }: { count: number }) {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-2 gap-1 rounded-[20px] bg-frost-wash p-1 shadow-hairline md:inline-flex md:gap-0.5 md:rounded-full md:p-[3px]">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="inline-flex min-h-11 flex-1 items-center justify-center px-3.5 md:min-h-[30px] md:flex-none">
          <TextBone type="text-body-sm" width="w-14" />
        </div>
      ))}
    </div>
  );
}

/**
 * The month control only. The US, Germany and Combined switch shows only for
 * an owner with Germany, and a skeleton can't read the countries without a
 * round trip, so it leaves the switch out rather than show one US Only lacks.
 */
export function ScreenControlsBone() {
  return (
    <div className="flex w-full flex-col gap-3 md:w-auto md:flex-row md:flex-wrap md:items-center">
      <MonthControlBone />
    </div>
  );
}

/** Table rows on a solid plate, as the screens' desktop tables. */
export function TableRowsBone({
  rows,
  columns,
  className,
}: {
  rows: number;
  /** Width classes, one per column. The last column is right-aligned, as amounts are. */
  columns: readonly string[];
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={className}>
      <div className="flex gap-4 border-b border-border bg-background px-4 py-2.5 md:px-6">
        {columns.map((width, index) => (
          <div
            key={index}
            className={cn("flex flex-1", index === columns.length - 1 && "justify-end")}>
            <TextBone type="text-caption" width={width} />
          </div>
        ))}
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className="flex gap-4 border-b border-border px-4 py-2.5 last:border-b-0 md:px-6">
          {columns.map((width, index) => (
            <div
              key={index}
              className={cn("flex flex-1", index === columns.length - 1 && "justify-end")}>
              <TextBone type="text-body-sm" width={width} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Rows of a phone card list: a title and amount, with a caption under. */
export function CardListBone({ rows }: { rows: number }) {
  return (
    <GlassBone className="divide-y divide-border overflow-hidden">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex flex-col gap-1 px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <TextBone type="text-body-sm" width="w-40" />
            <TextBone type="text-body-sm" width="w-16" />
          </div>
          <TextBone type="text-caption" width="w-28" />
        </div>
      ))}
    </GlassBone>
  );
}

/** A card's heading row: an h2-sized line and, if asked, a caption under it. */
export function CardHeadBone({
  width,
  hint,
  action,
  className,
}: {
  width: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6 md:py-5",
        className,
      )}>
      <div className="space-y-0.5">
        <TextBone type="text-body" width={width} />
        {hint && <TextBone type="text-caption" width={hint} />}
      </div>
      {action}
    </div>
  );
}

/**
 * The page column and heading, with the same classes as PageFrame, so the title
 * and controls stay put when the screen replaces this. The title is the real
 * text, since it never changes. A screen reader hears "Loading <title>...", and
 * the column says it's busy until the screen arrives.
 */
export function PageSkeleton({
  title,
  subtitle = "w-72",
  action,
  className,
  children,
}: {
  title: string;
  /** The width of the subtitle bar, or null for a page with none. */
  subtitle?: string | null;
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      aria-busy="true"
      className={cn(
        "-mx-4 flex flex-col gap-4 md:mx-auto md:w-full md:max-w-[1040px] md:gap-8",
        className,
      )}>
      <p role="status" className="sr-only">{`Loading ${title}...`}</p>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-heading font-medium text-ice-highlight">
            {title}
          </h1>
          {subtitle !== null && (
            <TextBone type="text-body-sm" width={cn("max-w-full", subtitle)} />
          )}
        </div>
        {action}
      </header>
      <div aria-hidden="true" className="relative flex flex-col gap-4 md:gap-8">
        {children}
      </div>
    </div>
  );
}
