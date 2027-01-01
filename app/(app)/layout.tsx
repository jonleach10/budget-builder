import type { ReactNode } from "react";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { redirect } from "next/navigation";
import { LogOutButton } from "@/features/auth/LogOutButton";
import { requireSession } from "@/features/auth/requireSession";
import { setupRedirect } from "@/features/settings/countries";
import { currentCountries } from "@/features/settings/currentCountries";

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireSession();
  // An owner chooses their countries once, on first sign-in, before any screen.
  const target = setupRedirect(await currentCountries(), false);
  if (target !== null) redirect(target);

  return (
    <SidebarProvider>
      <AppSidebar footer={<LogOutButton />} />
      <SidebarInset className="flex-1 flex flex-col relative">
        {/* On a phone the sidebar is a closed sheet, so its own trigger can't show. */}
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2 md:hidden">
          <SidebarTrigger className="size-11" />
          <span className="text-body-sm font-medium text-moon-mist">
            Budget Builder
          </span>
        </header>
        <main className="flex-1 p-8 overflow-auto">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
