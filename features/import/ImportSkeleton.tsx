import {
  Bone,
  ButtonBone,
  GlassBone,
  PageSkeleton,
  TextBone,
} from "@/components/page-skeleton";

/**
 * Import, laid out as ImportScreen: on a phone, the heading over a short panel,
 * as LaptopOnly; from md up, the narrow column with the file chooser card.
 */
export function ImportSkeleton() {
  return (
    <>
      <div aria-busy="true" className="-mx-4 flex flex-col gap-8 md:hidden">
        <p role="status" className="sr-only">
          Loading Import...
        </p>
        <h1 className="font-display text-heading font-medium text-ice-highlight">
          Import
        </h1>
        <div
          aria-hidden="true"
          className="flex flex-col items-center gap-3 px-6 py-16 text-center">
          <Bone className="size-14 rounded-full" />
          <TextBone type="text-body-sm" width="w-48" />
          <TextBone type="text-caption" width="w-64" />
          <ButtonBone className="w-44" />
        </div>
      </div>
      <div className="hidden md:mx-auto md:block md:w-full md:max-w-[760px]">
        <PageSkeleton title="Import">
          <GlassBone className="flex flex-col gap-5 p-6">
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-10">
              <Bone className="size-14 rounded-full" />
              <TextBone type="text-body-sm" width="w-56" />
              <TextBone type="text-caption" width="w-72" />
              <ButtonBone className="w-32" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <TextBone type="text-caption" width="w-24" />
              <ButtonBone className="w-24" />
            </div>
          </GlassBone>
        </PageSkeleton>
      </div>
    </>
  );
}
