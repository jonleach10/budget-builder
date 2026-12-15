import {
  Bone,
  ButtonBone,
  CardListBone,
  FieldBone,
  GlassBone,
  PageSkeleton,
  TableRowsBone,
  TextBone,
} from "@/components/page-skeleton";
import { cn } from "@/lib/utils";

/** The New Category field and Add Category, as AddCategoryForm. */
function AddCategoryBone({ className }: { className: string }) {
  return (
    <div className={className}>
      <div className="flex-1 space-y-1.5 md:max-w-[320px]">
        <TextBone type="text-caption" width="w-24" />
        <FieldBone className="w-full" />
      </div>
      <ButtonBone className="w-full md:w-32" />
    </div>
  );
}

/** A small card with a heading, a caption and a badge or button at the end. */
function OwnerCardBone({ className, end }: { className?: string; end: string }) {
  return (
    <GlassBone
      className={cn("flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between md:p-6", className)}>
      <div className="space-y-0.5">
        <TextBone type="text-body" width="w-32" />
        <TextBone type="text-caption" width="w-60" />
      </div>
      <Bone className={end} />
    </GlassBone>
  );
}

/** Settings, laid out as Categories, Countries and Base Currency. */
export function SettingsSkeleton() {
  return (
    <PageSkeleton title="Settings">
      <GlassBone className="hidden overflow-hidden md:block">
        <div className="px-6 py-5">
          <TextBone type="text-body" width="w-24" />
        </div>
        <TableRowsBone rows={8} columns={["w-40", "w-16", "w-24"]} />
        <AddCategoryBone className="flex flex-wrap items-end gap-x-3 gap-y-1.5 border-t border-border px-6 py-5" />
      </GlassBone>
      <div className="flex flex-col gap-3 md:hidden">
        <TextBone type="text-body" width="w-24" />
        <AddCategoryBone className="flex flex-col gap-3" />
        <CardListBone rows={6} />
      </div>
      <OwnerCardBone end="h-11 w-full rounded-full md:h-9 md:w-40" />
      <OwnerCardBone className="flex-row items-center justify-between max-md:order-first" end="h-6 w-12 rounded-md" />
    </PageSkeleton>
  );
}
