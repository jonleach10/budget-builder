/**
 * Times a click inside the page, with performance.now() on animation frames,
 * so Playwright's own polling adds nothing. A click can be timed in stages: a
 * write that shows its result at once (useOptimistic) and then waits for the
 * server's answer is two moments, and the bench reports both.
 */

/** Something on screen. A selector counts only where an element is visible. */
export type Condition =
  /** One matches, and its text holds every given text. */
  | { visible: string; text?: string | readonly string[] }
  | { hidden: string }
  | { url: string }
  | { path: string }
  /** The first match is another element than at the click, or its text changed. */
  | { changed: string }
  /** Fewer match than at the click, as when a row leaves a list. */
  | { fewer: string };

/** A metric, timed at the first frame where all its conditions hold, once the stage before it has. */
export type Stage = { metric: string; until: readonly Condition[] };

export type StageTimes = Record<string, number>;

/**
 * An interaction's stages: for a write that shows its result before the server
 * answers, shownMs for the result and then settledMs for the answer; otherwise
 * settledMs alone.
 */
export function interactionStages({
  shown,
  settled,
}: {
  shown?: readonly Condition[];
  settled: readonly Condition[];
}): Stage[] {
  const answer = { metric: "settledMs", until: settled };
  return shown === undefined ? [answer] : [{ metric: "shownMs", until: shown }, answer];
}

/**
 * Clicks `element`, then checks the stages in order on each frame, and gives
 * each stage's milliseconds from the click. A stage counts only from the frame
 * the stage before it held, so a later one can't be met by what was on screen
 * before the click. A stage not met within `limit` milliseconds is NaN.
 *
 * Runs in the page through Playwright's evaluate, so it uses nothing from
 * outside its own body.
 */
export function clickAndTime([element, stages, limit]: readonly [
  Node,
  readonly Stage[],
  number,
]): Promise<StageTimes> {
  return new Promise<StageTimes>((resolve) => {
    const shown = (node: Element) => {
      const box = node.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) return false;
      const style = getComputedStyle(node);
      return style.visibility !== "hidden" && style.display !== "none";
    };
    const visibleOf = (css: string) => [...document.querySelectorAll(css)].filter(shown);
    const conditions = stages.flatMap((stage) => stage.until);

    const before = new Map<string, { node: Element | undefined; text: string | null }>();
    const countBefore = new Map<string, number>();
    for (const condition of conditions) {
      if ("changed" in condition) {
        const node = visibleOf(condition.changed)[0];
        before.set(condition.changed, { node, text: node?.textContent ?? null });
      }
      if ("fewer" in condition) countBefore.set(condition.fewer, visibleOf(condition.fewer).length);
    }

    const holds = (condition: Condition) => {
      if ("visible" in condition) {
        const texts = typeof condition.text === "string" ? [condition.text] : (condition.text ?? []);
        return visibleOf(condition.visible).some((node) =>
          texts.every((text) => (node.textContent ?? "").includes(text)),
        );
      }
      if ("hidden" in condition) return visibleOf(condition.hidden).length === 0;
      if ("url" in condition) return location.href.includes(condition.url);
      if ("path" in condition) return location.pathname === condition.path;
      if ("fewer" in condition) {
        return visibleOf(condition.fewer).length < (countBefore.get(condition.fewer) ?? 0);
      }
      const was = before.get(condition.changed);
      const now = visibleOf(condition.changed)[0];
      return now !== undefined && (now !== was?.node || now.textContent !== was?.text);
    };

    const times: StageTimes = {};
    let next = 0;
    const start = performance.now();
    (element as HTMLElement).click();
    const tick = () => {
      const spent = performance.now() - start;
      while (next < stages.length && stages[next].until.every(holds)) {
        times[stages[next].metric] = spent;
        next += 1;
      }
      if (next === stages.length) {
        resolve(times);
      } else if (spent > limit) {
        for (const stage of stages.slice(next)) times[stage.metric] = Number.NaN;
        resolve(times);
      } else {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  });
}
