import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PageFrameProps = {
  title: string;
  subtitle: string;
  /**
   * Puts the subtitle under the action. For a screen whose action changes the subtitle, so a
   * longer one can't push the button that was just clicked away from the pointer.
   */
  subtitleLast?: boolean;
  action?: ReactNode;
  children: ReactNode;
};

/**
 * The heading and column for an app page. The negative margin leaves a 16px
 * gutter on a phone, because the app layout's padding is sized for a desktop.
 */
export function PageFrame({ title, subtitle, subtitleLast = false, action, children }: PageFrameProps) {
  const note = (
    <p className={cn("text-body-sm text-muted-foreground", subtitleLast && "-mt-2 w-full")}>{subtitle}</p>
  );
  return (
    <div className="-mx-4 flex flex-col gap-4 md:mx-auto md:w-full md:max-w-[1040px] md:gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        {/* A trip's page has the owner's own name for it here, which can be one long word. */}
        <div className="min-w-0 space-y-2">
          <h1 className="font-display text-heading font-medium text-ice-highlight [overflow-wrap:anywhere]">
            {title}
          </h1>
          {!subtitleLast && note}
        </div>
        {action}
        {subtitleLast && note}
      </header>
      <div className="relative flex flex-col gap-4 md:gap-8">{children}</div>
    </div>
  );
}
