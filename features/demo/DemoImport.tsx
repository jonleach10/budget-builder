"use client";

import { useMemo } from "react";
import { ImportScreen } from "@/features/import/ImportScreen";
import { importActions } from "./demoActions";
import { useDemo } from "./DemoShell";
import { statementsUpTo } from "./household";

/**
 * The app's Import, with the household's statements up to the demo's own day. Most of
 * their rows are stored already, and the newest days are new. A visitor can't add a file,
 * so no real statement gets in.
 */
export function DemoImport() {
  const demo = useDemo();
  const actions = useMemo(() => importActions(demo), [demo]);
  const files = useMemo(
    () => statementsUpTo(demo.today, demo.today).map(({ name, text }) => new File([text], name)),
    [demo.today],
  );
  return (
    <ImportScreen
      subtitle="Import the household's newest statements. Rows already stored are skipped."
      actions={actions}
      sampleFiles={files}
    />
  );
}
