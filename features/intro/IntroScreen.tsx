import type { ReactNode } from "react";
import { Code, Globe, Smartphone, Upload, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LOGIN_PATH } from "@/features/auth/routeFor";

const CODE_URL = "https://github.com/jonleach10/budget-builder";

const POINTS: { title: string; text: string; icon: LucideIcon }[] = [
  {
    title: "Two Banks, One View",
    text: "US accounts are budgeted in USD and German accounts in EUR. The combined view converts EUR to USD at European Central Bank rates.",
    icon: Globe,
  },
  {
    title: "Import, Then Review",
    text: "A bank's CSV file imports in one step, and rows already imported are skipped. Rows with no category wait in the Review Inbox, grouped by merchant.",
    icon: Upload,
  },
  {
    title: "Laptop and Phone",
    text: "Every screen works at phone width. Import on a laptop, where the bank files are, and check the budget on a phone.",
    icon: Smartphone,
  },
];

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-4 font-eyebrow text-[13px] uppercase tracking-[0.1em] text-moon-mist sm:text-[15px]">
      <span className="h-px w-8 shrink-0 bg-linear-to-r from-transparent to-glass-edge sm:w-16" aria-hidden="true" />
      {children}
      <span className="h-px w-8 shrink-0 bg-linear-to-l from-transparent to-glass-edge sm:w-16" aria-hidden="true" />
    </p>
  );
}

const footerLink =
  "inline-flex min-h-11 items-center rounded-md text-foreground underline underline-offset-3 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0";

/**
 * What someone sees at the site's address before they log in. Fixed text only:
 * it's public, and it shows even when the login service can't be reached.
 */
export function IntroScreen() {
  return (
    <div className="relative min-h-screen">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="glass-spotlight absolute inset-x-0 top-0 h-160 mask-[linear-gradient(black_40%,transparent)] opacity-60" />
        <div className="absolute inset-x-0 top-0 h-190 bg-[linear-gradient(var(--color-frost-wash)_1px,transparent_1px),linear-gradient(90deg,var(--color-frost-wash)_1px,transparent_1px)] mask-[radial-gradient(ellipse_at_top,black_25%,transparent_70%)] bg-size-[80px_80px]" />
      </div>

      <div className="relative mx-auto flex max-w-[1200px] flex-col px-4 sm:px-6">
        <header className="flex min-h-14 items-center justify-between gap-4 sm:min-h-18">
          <span className="font-display text-subheading font-medium text-ice-highlight">
            Budget Builder
          </span>
          <Button variant="outline" asChild className="hidden sm:inline-flex">
            <a href={CODE_URL}>
              <Code aria-hidden="true" />
              View the Code
            </a>
          </Button>
        </header>

        <main>
          <section className="flex flex-col items-center gap-5 pt-14 pb-16 text-center sm:gap-6 sm:pt-24 sm:pb-30">
            <Eyebrow>A personal finance project</Eyebrow>
            <h1 className="text-ice-gradient max-w-[820px] font-display text-4xl font-medium sm:text-display">
              One budget across two banks and two currencies
            </h1>
            <p className="max-w-[600px] text-body text-moon-mist">
              Budget Builder brings joint accounts at a US bank and a German bank into one monthly
              budget, with a USD view, a EUR view and a combined view.
            </p>
            <Button asChild className="h-11 w-full px-5 sm:w-auto">
              <a href={CODE_URL}>View the Code</a>
            </Button>
          </section>

          <section
            className="flex flex-col items-center gap-5 pb-16 sm:gap-8 sm:pb-30"
            aria-labelledby="what-it-does"
          >
            <h2
              id="what-it-does"
              className="font-display text-heading-sm font-medium text-ice-highlight sm:text-heading"
            >
              What It Does
            </h2>
            <ul className="grid w-full gap-4 md:grid-cols-3">
              {POINTS.map(({ title, text, icon: Icon }) => (
                <li key={title} className="flex">
                  <Card className="flex w-full flex-col gap-3 p-4 sm:p-6">
                    <span
                      className="hidden size-14 items-center justify-center rounded-full bg-frost-wash text-foreground shadow-hairline sm:flex"
                      aria-hidden="true"
                    >
                      <Icon className="size-6" strokeWidth={1.5} />
                    </span>
                    <h3 className="text-body font-medium text-ice-highlight">{title}</h3>
                    <p className="text-body-sm text-moon-mist">{text}</p>
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        </main>

        <footer className="flex flex-col gap-x-6 gap-y-1 border-t border-border pt-6 pb-10 text-caption text-muted-foreground sm:flex-row sm:items-center">
          <p>A personal project with one user. There&apos;s no signup.</p>
          <Link href={LOGIN_PATH} prefetch={false} className={footerLink}>
            Owner Log In
          </Link>
          <a href={CODE_URL} className={`${footerLink} sm:ml-auto`}>
            Code on GitHub
          </a>
        </footer>
      </div>
    </div>
  );
}
