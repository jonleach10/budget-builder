import type { Metadata } from "next";
import { requireSession } from "@/features/auth/requireSession";
import { importStatementsAction } from "@/features/import/actions";
import { importSubtitle } from "@/features/import/importMessages";
import { ImportScreen } from "@/features/import/ImportScreen";
import { currentCountries } from "@/features/settings/currentCountries";

export const metadata: Metadata = { title: "Import" };

export default async function ImportPage() {
  await requireSession();

  return (
    <ImportScreen
      subtitle={importSubtitle(await currentCountries())}
      actions={{ importStatements: importStatementsAction }}
    />
  );
}
