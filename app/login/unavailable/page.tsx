import type { Metadata } from "next";
import { AuthCard } from "@/features/auth/AuthCard";
import { TryAgainButton } from "@/features/auth/TryAgainButton";

export const metadata: Metadata = { title: "Login Unavailable" };

/** The proxy shows this in place of any page while the login service is out. */
export default function Page() {
  return (
    <AuthCard
      title="Login Unavailable"
      description="The login service can't be reached, so this page can't open. Try again in a few minutes."
    >
      <TryAgainButton />
    </AuthCard>
  );
}
