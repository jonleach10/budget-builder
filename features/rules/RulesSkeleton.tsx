import {
  ButtonBone,
  CardListBone,
  PageSkeleton,
  TableRowsBone,
  TextBone,
} from "@/components/page-skeleton";

/** One rule group: a card with a table on a laptop, a heading and cards on a phone. */
function RuleGroupBone({ rows, hint }: { rows: number; hint: string }) {
  return (
    <div className="flex flex-col gap-3 md:gap-0 md:overflow-hidden md:rounded-2xl md:bg-card md:shadow-glass">
      <div className="space-y-0.5 md:px-6 md:py-5">
        <TextBone type="text-body" width="w-24" />
        <TextBone type="text-caption" width={hint} />
      </div>
      <TableRowsBone
        rows={rows}
        columns={["w-8", "w-40", "w-28", "w-24", "w-20"]}
        className="hidden md:block"
      />
      <div className="md:hidden">
        <CardListBone rows={rows} />
      </div>
    </div>
  );
}

/** Rules, laid out as Add Rule and the ID and text rule groups. */
export function RulesSkeleton() {
  return (
    <PageSkeleton
      title="Rules"
      subtitle="w-[min(100%,640px)]"
      action={<ButtonBone className="w-full md:w-28" />}>
      <RuleGroupBone rows={2} hint="w-60" />
      <RuleGroupBone rows={6} hint="w-[min(100%,560px)]" />
    </PageSkeleton>
  );
}
