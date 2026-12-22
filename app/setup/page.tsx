import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/features/auth/AuthCard";
import { LogOutButton } from "@/features/auth/LogOutButton";
import { requireSession } from "@/features/auth/requireSession";
import { setupRedirect } from "@/features/settings/countries";
import { CountriesSetupForm } from "@/features/settings/CountriesSetupForm";
import { currentCountries } from "@/features/settings/currentCountries";

export const metadata: Metadata = { title: "Choose Your Countries" };

export default async function Page() {
  await requireSession();
  const target = setupRedirect(await currentCountries(), true);
  if (target !== null) redirect(target);

  return (
    <AuthCard
      title="Choose Your Countries"
      description="Where are your bank accounts? You can change this later in Settings."
    >
      <CountriesSetupForm />
      <LogOutButton />
    </AuthCard>
  );
}
