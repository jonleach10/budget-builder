import {
  Bone,
  CardListBone,
  FieldBone,
  GlassBone,
  MonthControlBone,
  PageSkeleton,
  TableRowsBone,
  TextBone,
} from "@/components/page-skeleton";

/** A check box and its label, as CheckField. */
function CheckBone() {
  return (
    <div className="flex min-h-11 items-center gap-2 md:min-h-9">
      <Bone className="size-4" />
      <TextBone type="text-body-sm" width="w-24" />
    </div>
  );
}

/** Transactions, laid out as its filters, then the table or the phone cards. */
export function TransactionsSkeleton() {
  return (
    <PageSkeleton
      title="Transactions"
      action={
        <div className="w-full md:w-auto">
          <MonthControlBone />
        </div>
      }>
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
        <FieldBone className="w-full md:w-auto md:min-w-[200px] md:flex-1" />
        <div className="grid grid-cols-2 gap-3 md:contents">
          <FieldBone className="w-full md:w-[168px]" />
          <FieldBone className="w-full md:w-[148px]" />
        </div>
        <div className="flex items-center justify-between gap-3 md:contents">
          <CheckBone />
          <CheckBone />
        </div>
      </div>
      <GlassBone className="hidden overflow-hidden md:block">
        <TableRowsBone
          rows={10}
          columns={["w-12", "w-48", "w-20", "w-16", "w-20", "w-16", "w-10"]}
        />
      </GlassBone>
      <div className="md:hidden">
        <CardListBone rows={8} />
      </div>
    </PageSkeleton>
  );
}
