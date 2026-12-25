import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { EmptyPanel } from "@/features/budget/ScreenParts";
import { cn } from "@/lib/utils";

/**
 * A page beside the sidebar that's only a message, so the panel's title is the
 * page's heading. The column is PageFrame's.
 */
export function MessageScreen({
  icon: Icon,
  tone = "plain",
  title,
  text,
  children,
}: {
  icon: LucideIcon;
  tone?: "plain" | "error";
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="-mx-4 md:mx-auto md:w-full md:max-w-[1040px]">
      <EmptyPanel
        heading="h1"
        title={title}
        text={text}
        icon={
          <span
            className={cn(
              "inline-flex size-14 items-center justify-center rounded-full bg-frost-wash shadow-hairline",
              tone === "error" ? "text-ember-glow" : "text-foreground",
            )}>
            <Icon className="size-6" strokeWidth={1.5} aria-hidden="true" />
          </span>
        }>
        {children}
      </EmptyPanel>
    </div>
  );
}
