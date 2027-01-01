import Link from "next/link";
import { SquareArrowOutUpRight } from "lucide-react";
import { OutlineButton } from "@/components/ui/action-buttons";
import { Badge } from "@/components/ui/badge";
import { CODE_URL } from "./settings";

/**
 * Says on every screen that nothing here is real. Inside the portfolio's page it offers
 * the whole window, and on its own it offers the code.
 */
export function DemoBar({ embedded }: { embedded: boolean }) {
  return (
    <div
      role="region"
      aria-label="Demo"
      className="bg-background md:sticky md:top-0 md:z-20">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border bg-frost-wash px-4 py-1.5 text-caption text-moon-mist md:h-11 md:flex-nowrap">
        <Badge>Demo</Badge>
        <p className="order-last basis-full md:order-none md:min-w-0 md:flex-1 md:basis-auto md:truncate">
          This is sample data for a household in the US and Germany. Reload the page to reset it.
        </p>
        <OutlineButton asChild className="ml-auto md:h-8 md:px-3">
          {/* A new tab, because the portfolio's page stays open behind the demo. */}
          <Link href={embedded ? "/" : CODE_URL} target="_blank" rel="noopener" prefetch={false}>
            <SquareArrowOutUpRight strokeWidth={1.5} aria-hidden="true" />
            {embedded ? "Open Full Screen" : "View the Code"}
          </Link>
        </OutlineButton>
      </div>
    </div>
  );
}
