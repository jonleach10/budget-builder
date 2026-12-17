import { requireSession } from "@/features/auth/requireSession";
import { importSubtitle } from "@/features/import/importMessages";
import { ImportScreen } from "@/features/import/ImportScreen";
import { currentCountries } from "@/features/settings/currentCountries";

export default async function ImportPage() {
  await requireSession();

  return <ImportScreen subtitle={importSubtitle(await currentCountries())} />;
}
