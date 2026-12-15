import {
  Bone,
  ButtonBone,
  CardHeadBone,
  CardListBone,
  GlassBone,
  PageSkeleton,
  ScreenControlsBone,
  TableRowsBone,
  TextBone,
} from "@/components/page-skeleton";

/** The review count line, as InfoNotice. */
export function InfoNoticeBone() {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-frost-wash px-4 py-3 shadow-hairline">
      <Bone className="size-4 rounded-full" />
      <TextBone type="text-body-sm" width="w-56" />
    </div>
  );
}

function FigureBone({ big = false }: { big?: boolean }) {
  return (
    <div>
      <TextBone type="text-caption" width="w-16" />
      <TextBone
        type={big ? "text-[32px] leading-[1.1]" : "text-subheading"}
        width={big ? "w-36" : "w-24"}
        className="mt-1.5"
      />
    </div>
  );
}

/** Overview, laid out as MonthSummary, the three tiles and TrendCard. */
export function OverviewSkeleton() {
  return (
    <PageSkeleton title="Overview" action={<ScreenControlsBone />}>
      <InfoNoticeBone />
      <div className="grid gap-4">
        <GlassBone className="grid grid-cols-2 gap-x-3 gap-y-3 p-4 md:grid-cols-3 md:gap-x-6 md:gap-y-5 md:p-6">
          <div className="order-3 md:order-1">
            <FigureBone />
          </div>
          <div className="order-3 md:order-2">
            <FigureBone />
          </div>
          <div className="order-1 col-span-2 md:order-3 md:col-span-1">
            <FigureBone big />
          </div>
          <div className="order-2 col-span-2 flex flex-col gap-2 md:order-4 md:col-span-3">
            <Bone className="h-1.5 w-full rounded-full" />
            <TextBone type="text-caption" width="w-32" />
          </div>
        </GlassBone>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
          <GlassBone className="p-4 md:p-6">
            <FigureBone />
          </GlassBone>
          <GlassBone className="p-4 md:p-6">
            <FigureBone />
            <TextBone type="text-caption" width="w-28" className="mt-1" />
          </GlassBone>
          <GlassBone className="col-span-2 p-4 md:col-span-1 md:p-6">
            <FigureBone />
            <TextBone type="text-caption" width="w-36" className="mt-1" />
          </GlassBone>
        </div>
      </div>
      <GlassBone className="overflow-hidden">
        <CardHeadBone width="w-32" action={<ButtonBone className="w-28" />} />
        <div className="px-4 pb-3 md:px-6">
          <TextBone type="text-body-sm" width="w-40" />
        </div>
        <div className="px-4 pb-5 md:pl-[80px] md:pr-[104px]">
          <Bone className="h-40 w-full rounded-xl md:h-60" />
        </div>
      </GlassBone>
    </PageSkeleton>
  );
}

/** Budget, laid out as BudgetTable on a laptop and BudgetCards on a phone. */
export function BudgetSkeleton() {
  return (
    <PageSkeleton
      title="Budget"
      action={
        <ScreenControlsBone extra={<ButtonBone className="hidden w-28 md:block" />} />
      }>
      <InfoNoticeBone />
      <GlassBone className="hidden overflow-hidden md:block">
        <div className="px-6 py-5">
          <TextBone type="text-body" width="w-40" />
          <TextBone type="text-caption" width="w-64" className="mt-0.5" />
        </div>
        <TableRowsBone rows={8} columns={["w-32", "w-20", "w-16", "w-20", "w-24"]} />
      </GlassBone>
      <div className="flex flex-col gap-4 md:hidden">
        <GlassBone className="flex flex-col gap-3 p-4">
          <div className="grid grid-cols-2 gap-3">
            <FigureBone />
            <FigureBone />
          </div>
          <FigureBone big />
        </GlassBone>
        <CardListBone rows={6} />
        <ButtonBone className="w-full" />
      </div>
    </PageSkeleton>
  );
}
