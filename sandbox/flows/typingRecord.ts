import type { BrowserContext, Page } from "@playwright/test";

/**
 * Records what happens to every text field in a page: focus, each input event, and each time
 * code sets a field's value. Typed text has been lost now and then on GitHub's machines, never
 * on a Mac, and only this shows at which step. Only made-up rows are ever in the sandbox.
 */

type Recording = { typing?: string[] };

const KEPT = 400;

export async function recordTyping(context: BrowserContext): Promise<void> {
  await context.addInitScript((kept) => {
    const log: string[] = [];
    (window as unknown as { typing: string[] }).typing = log;
    const add = (line: string) => {
      log.push(`${performance.now().toFixed(1)} ${line}`);
      if (log.length > kept) log.shift();
    };
    const nameOf = (target: EventTarget | null) =>
      target instanceof HTMLElement
        ? `${target.tagName.toLowerCase()}[${target.getAttribute("aria-label") ?? (target.id || (target.dataset.slot ?? ""))}]`
        : String(target);

    for (const type of ["focusin", "focusout", "beforeinput", "input", "select", "click"]) {
      const note = (event: Event) => {
        const field = event.target instanceof HTMLInputElement ? event.target : null;
        const value = field === null ? "" : ` "${field.value}" ${field.selectionStart}-${field.selectionEnd}`;
        add(`${type} ${nameOf(event.target)}${value}`);
      };
      document.addEventListener(type, note, true);
    }

    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
      add(`focus() ${nameOf(this)}`);
      focus.call(this, options);
    };

    const value = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    Object.defineProperty(HTMLInputElement.prototype, "value", {
      ...value,
      set(this: HTMLInputElement, next: string) {
        const was = String(value?.get?.call(this));
        if (was !== String(next)) add(`value= ${nameOf(this)} "${was}" -> "${next}"`);
        value?.set?.call(this, next);
      },
    });

    // When a form's background read went and arrived, such as a row's trips. Only observed:
    // the error reports send nothing through a `fetch` that isn't the browser's own.
    new PerformanceObserver((list) => {
      for (const { name, startTime, duration } of list.getEntries()) {
        const { pathname } = new URL(name, location.href);
        if (pathname.startsWith("/_next/static/")) continue;
        add(`read ${pathname} from ${startTime.toFixed(1)} to ${(startTime + duration).toFixed(1)}`);
      }
    }).observe({ type: "resource", buffered: true });
  }, KEPT);
}

/** The last lines of the record, newest last. */
export async function typingRecord(page: Page, lines = 60): Promise<string> {
  const log = await page.evaluate(() => (window as unknown as Recording).typing ?? []);
  return log.slice(-lines).join("\n");
}
