import type { Metadata } from "next";
import { IntroScreen } from "@/features/intro/IntroScreen";

// The one page a search engine may list. Its tab keeps the app's name alone.
export const metadata: Metadata = {
  description:
    "A personal budget for joint accounts at a US bank and a German bank, in USD, in EUR and combined.",
  robots: { index: true, follow: true },
};

export default function IntroPage() {
  return <IntroScreen />;
}
