/**
 * What counts as an accessibility fault, and how a run's faults compare with the
 * ones that are known. The browser part is in flows/accessibilityScan.ts.
 */

/** Where the known faults are written down, named in every message. */
const KNOWN_LIST = "sandbox/flows/knownFindings.ts";
/** A table can have the same fault in every row, so only the first few are printed. */
const ELEMENTS_SHOWN = 3;

export type Finding = {
  /** axe's name for the rule, such as `color-contrast`. The known list goes by it. */
  rule: string;
  /** What's wrong, in a sentence. */
  says: string;
  /** Each element at fault, and what's wrong with it. */
  elements: readonly string[];
};

/** The parts of axe's own result that are read here. */
type AxeViolation = {
  id: string;
  impact?: string | null;
  help: string;
  helpUrl: string;
  nodes: readonly { target: readonly unknown[]; html: string; failureSummary?: string }[];
};

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** axe has four grades. The lower two, moderate and minor, don't fail a screen. */
export function seriousFindings(violations: readonly AxeViolation[]): Finding[] {
  return violations
    .filter(({ impact }) => impact === "serious" || impact === "critical")
    .map(({ id, impact, help, helpUrl, nodes }) => ({
      rule: id,
      says: `${help} (${impact}). ${helpUrl}`,
      elements: nodes.map(
        ({ target, html, failureSummary = "" }) => `${target.join(" ")}: ${oneLine(html)}. ${oneLine(failureSummary)}`,
      ),
    }));
}

function newFault(where: string, { rule, says, elements }: Finding): string {
  const more = elements.length - ELEMENTS_SHOWN;
  return [
    `${where}: ${rule} is a new fault. ${says}`,
    ...elements.slice(0, ELEMENTS_SHOWN).map((element) => `  On ${element}`),
    ...(more > 0 ? [`  And ${more} more.`] : []),
    `  Fix it. ${KNOWN_LIST} is only for faults that were there before the scan was.`,
  ].join("\n");
}

function goneFault(where: string, rule: string): string {
  return `${where}: ${rule} is on the known list, and isn't found any more. Take it off ${KNOWN_LIST}, so it can't come back.`;
}

/** One message for each fault that isn't known, and for each known one that's gone. None when they match. */
export function problemsOn(where: string, found: readonly Finding[], known: readonly string[]): string[] {
  const rules = new Set(found.map(({ rule }) => rule));
  return [
    ...found.filter(({ rule }) => !known.includes(rule)).map((finding) => newFault(where, finding)),
    ...known.filter((rule) => !rules.has(rule)).map((rule) => goneFault(where, rule)),
  ];
}
