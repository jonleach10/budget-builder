import {
  Bone,
  ButtonBone,
  CardHeadBone,
  FieldBone,
  GlassBone,
  PageSkeleton,
  TableRowsBone,
  TextBone,
  TogglePillsBone,
} from "@/components/page-skeleton";

/** The picker, then Rename Account and Add Account, as HeaderActions. */
function HeaderActionsBone() {
  return (
    <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row md:items-end">
      <div className="flex w-full flex-col gap-1.5 md:w-[300px]">
        <TextBone type="text-caption" width="w-14" />
        <FieldBone className="w-full" />
      </div>
      <div className="flex gap-2">
        <ButtonBone className="flex-1 md:w-36 md:flex-none" />
        <ButtonBone className="flex-1 md:w-32 md:flex-none" />
      </div>
    </div>
  );
}

/** The period shortcuts and the From and To months, as PeriodControl. */
function PeriodBone() {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-x-6">
      <TogglePillsBone count={4} phoneGrid />
      <div className="grid grid-cols-2 gap-3 md:flex md:items-center">
        <FieldBone className="w-full md:w-[200px]" />
        <FieldBone className="w-full md:w-[200px]" />
      </div>
    </div>
  );
}

/** Accounts, laid out as its period, category, trend and merchant cards. */
export function AccountSkeleton() {
  return (
    <PageSkeleton title="Accounts" action={<HeaderActionsBone />}>
      <PeriodBone />
      <GlassBone className="px-4 pt-4 pb-2 md:px-6 md:pt-5 md:pb-4">
        <TextBone type="text-body" width="w-44" />
        <TextBone type="text-caption" width="w-64" className="mt-0.5" />
        <div className="mt-4 mb-2 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[296px_minmax(0,1fr)] md:items-start md:gap-8">
          <Bone className="mx-auto size-[248px] rounded-full md:size-[280px]" />
          <div className="flex flex-col">
            {Array.from({ length: 6 }, (_, row) => (
              <div
                key={row}
                className="flex justify-between gap-3 border-b border-border py-2.5 last:border-b-0">
                <TextBone type="text-body-sm" width="w-32" />
                <TextBone type="text-body-sm" width="w-16" />
              </div>
            ))}
          </div>
        </div>
      </GlassBone>
      <GlassBone className="overflow-hidden">
        <CardHeadBone width="w-36" action={<ButtonBone className="w-28" />} />
        <div className="px-4 pb-5 md:px-6">
          <Bone className="h-40 w-full rounded-xl md:h-60" />
        </div>
      </GlassBone>
      <GlassBone className="overflow-hidden pb-1">
        <div className="px-4 pt-4 pb-3 md:px-6 md:pt-5 md:pb-3.5">
          <TextBone type="text-body" width="w-32" />
        </div>
        <TableRowsBone rows={5} columns={["w-6", "w-40", "w-12", "w-20"]} />
      </GlassBone>
    </PageSkeleton>
  );
}
