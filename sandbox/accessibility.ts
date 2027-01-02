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

/** The parts of axe's own result that are read here, for a rule it couldn't decide. */
type AxeUndecided = {
  id: string;
  nodes: readonly { target: readonly unknown[]; html: string; any: readonly { data?: { messageKey?: string } | null }[] }[];
};

export type Undecided = {
  /** axe's name for what was in the way, such as `bgGradient`. */
  reason: string;
  element: string;
};

/** The text whose contrast axe couldn't work out. It isn't a fault, and nobody has checked it either. */
export function undecidedText(incomplete: readonly AxeUndecided[]): Undecided[] {
  return incomplete
    .filter(({ id }) => id === "color-contrast")
    .flatMap(({ nodes }) => nodes)
    .map(({ target, html, any }) => ({
      reason: any.map(({ data }) => data?.messageKey).find((key) => key !== undefined) ?? "no reason given",
      element: `${target.join(" ")}: ${oneLine(html)}`,
    }));
}

/**
 * One message for each new reason. A known reason that's gone is fine, because an
 * empty screen can fill up during a month, and its text is then decided.
 */
export function newlyUndecided(where: string, found: readonly Undecided[], known: readonly string[]): string[] {
  const unknown = found.filter(({ reason }) => !known.includes(reason));
  return [...Map.groupBy(unknown, ({ reason }) => reason)].map(([reason, texts]) =>
    [
      `${where}: axe can't tell the contrast of ${texts.length} texts (${reason}), so nothing checks them.`,
      ...texts.slice(0, ELEMENTS_SHOWN).map(({ element }) => `  On ${element}`),
      `  Check them by eye or by hand, then add ${reason} for this screen to ${KNOWN_LIST}.`,
    ].join("\n"),
  );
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
