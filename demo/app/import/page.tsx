import type { Metadata } from "next";
import { DemoImport } from "@/features/demo/DemoImport";

export const metadata: Metadata = { title: "Import" };

export default function ImportPage() {
  return <DemoImport />;
}
