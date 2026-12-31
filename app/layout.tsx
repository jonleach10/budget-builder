import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
});
// Not preloaded: it sets only eyebrow labels and bank text, on Review, Rules,
// Import, row edits and notices, not on Log In, Overview, Budget or Accounts.
// The browser fetches its 40 KB when a screen that uses it draws.
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  preload: false,
});

// Each page gives its own name, always fixed text: a title stays in the
// browser's history, so it never holds an account name, an amount or bank text.
export const metadata: Metadata = {
  title: { template: "%s · Budget Builder", default: "Budget Builder" },
  // Search engines stay out of every page but the intro, which says otherwise.
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Draws every page per request, so its scripts carry that request's nonce.
  // A prebuilt page has none, and the policy in proxy.ts would block its scripts.
  await connection();

  return (
    <html lang="en" className={`dark ${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen">
        {children}
      </body>
    </html>
  );
}
