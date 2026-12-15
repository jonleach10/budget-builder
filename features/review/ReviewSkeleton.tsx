import {
  Bone,
  GlassBone,
  PageSkeleton,
  TextBone,
  TogglePillsBone,
} from "@/components/page-skeleton";

/** The Review Inbox, laid out as its section tabs and a list of merchant groups. */
export function ReviewSkeleton() {
  return (
    <PageSkeleton title="Review Inbox">
      <div className="md:self-start">
        <TogglePillsBone count={4} phoneGrid />
      </div>
      <GlassBone className="divide-y divide-border overflow-hidden">
        {Array.from({ length: 8 }, (_, row) => (
          <div
            key={row}
            className="grid min-h-16 grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 md:min-h-14 md:grid-cols-[20px_minmax(0,1fr)_80px_112px_176px] md:px-6">
            <Bone className="size-4" />
            <div>
              <TextBone type="text-body-sm" width="w-40" />
              <TextBone type="text-caption" width="w-28" className="md:hidden" />
            </div>
            <TextBone type="text-body-sm" width="w-16" className="text-right" />
            <TextBone type="text-body-sm" width="w-20" className="hidden text-right md:block" />
            <TextBone type="text-body-sm" width="w-28" className="hidden md:block" />
          </div>
        ))}
      </GlassBone>
    </PageSkeleton>
  );
}
